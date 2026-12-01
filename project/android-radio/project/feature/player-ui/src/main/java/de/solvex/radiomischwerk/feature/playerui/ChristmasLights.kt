package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Paint
import android.graphics.RectF
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.withInfiniteAnimationFrameMillis
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.imageResource
import de.solvex.radiomischwerk.design.RadioHaloMode
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import org.json.JSONArray
import org.json.JSONObject

// Weihnachtsdeko des Players: fotografierte Lichterkette rundum, deren Birnen einzeln und zufällig
// langsam aufleuchten. Geometrie und Zufallsfolge entsprechen xmas-frame.js der Webseite.

internal const val ChristmasDeckRadius = 24f

/** Seitenverhältnis der Eckgirlande (Breite : Höhe des Fotos). */
internal const val GarlandAspect = 1381f / 887f

internal data class ChristmasLightProfile(
    val spacingWide: Float, val spacingCompact: Float,
    val inset: Float, val sag: Float,
    val bulbWide: Float, val bulbCompact: Float,
    val cableWide: Float, val cableCompact: Float,
    val seed: Int, val shortestMs: Int, val longestMs: Int,
    val dim: Float, val rest: Float,
    val colors: List<String> = listOf("warmweiss", "rot", "gruen", "bernstein", "eisblau"),
    val bulbAspect: Float = 1.4f,
)

internal data class ChristmasSnowProfile(
    val cycleSeconds: Int, val seed: Int,
    val rate: Float, val min: Int, val max: Int, val widths: List<Float>, val speeds: List<Float>,
    val opacities: List<Float>, val foreground: Float, val middle: Float,
)

internal class ChristmasScene(data: JSONObject) {
    val wideAt = data.number("wideAt")
    val lights = data.getJSONObject("lights").run {
        val spacing = getJSONObject("spacing")
        val bulb = getJSONObject("bulb")
        val cable = getJSONObject("cable")
        val period = getJSONArray("periodMs")
        val colors = getJSONArray("colors")
        ChristmasLightProfile(spacing.number("wide"), spacing.number("compact"), number("inset"), number("sag"),
            bulb.number("wide"), bulb.number("compact"), cable.number("wide"), cable.number("compact"),
            getInt("seed"), period.getInt(0), period.getInt(1), number("dim"), number("rest"),
            List(colors.length()) { colors.getString(it) }, number("bulbAspect"))
    }
    val snow = data.getJSONObject("snow").snowProfile()
    val playerSnow = data.getJSONObject("playerSnow").snowProfile()
}

private fun JSONObject.snowProfile() = ChristmasSnowProfile(getInt("cycleSeconds"), getInt("seed"), number("rate"),
    getInt("min"), getInt("max"), getJSONArray("widths").numbers(), getJSONArray("speeds").numbers(),
    getJSONArray("opacities").numbers(), number("foreground"), number("middle"))

private fun JSONArray.numbers() = List(length()) { getDouble(it).toFloat() }
private fun JSONObject.number(name: String) = getDouble(name).toFloat()

@Composable
internal fun rememberChristmasScene(): ChristmasScene {
    val resources = LocalContext.current.resources
    return remember(resources) {
        resources.openRawResource(R.raw.xmas_player).bufferedReader().use { ChristmasScene(JSONObject(it.readText())) }
    }
}

/** Mulberry32 wie in xmas-frame.js: gleiche Folge auf allen Plattformen. */
internal fun christmasRandom(seed: Int): () -> Double {
    var state = seed
    return {
        state += 0x6D2B79F5
        var value = (state xor (state ushr 15)) * (1 or state)
        value = (value + (value xor (value ushr 7)) * (61 or value)) xor value
        (value xor (value ushr 14)).toUInt().toDouble() / 4294967296.0
    }
}

internal data class TwinkleTiming(val periodMs: Int, val delayMs: Int)

/** Eigener Takt und Versatz je Birne; der Index zählt ab Mitte oben im Uhrzeigersinn. */
internal fun twinkleTiming(index: Int, lights: ChristmasLightProfile): TwinkleTiming {
    val next = christmasRandom(lights.seed + index * 7919)
    val period = Math.round(lights.shortestMs + next() * (lights.longestMs - lights.shortestMs)).toInt()
    return TwinkleTiming(period, -Math.round(next() * period).toInt())
}

private val TwinkleEasing = CubicBezierEasing(.42f, 0f, .58f, 1f)

/** Leuchtkurve von christmas-twinkle: dunkel, sanft aufleuchten, langsam verlöschen. */
internal fun twinkleOpacity(timeMs: Long, timing: TwinkleTiming, dim: Float): Float {
    val progress = (((timeMs - timing.delayMs) % timing.periodMs + timing.periodMs) % timing.periodMs).toFloat() / timing.periodMs
    val keys = listOf(0f to dim, .13f to .9f, .2f to 1f, .29f to .7f, .4f to dim, 1f to dim)
    val end = keys.indexOfFirst { it.first >= progress }.coerceAtLeast(1)
    val (from, low) = keys[end - 1]
    val (to, high) = keys[end]
    return low + (high - low) * TwinkleEasing.transform(((progress - from) / (to - from)).coerceIn(0f, 1f))
}

internal data class LightBulb(val x: Float, val y: Float, val index: Int)
internal data class LightSpan(val from: Offset, val control: Offset, val to: Offset)
internal data class LightLayout(val bulbs: List<LightBulb>, val spans: List<LightSpan>, val count: Int)

private fun perimeterPoint(left: Float, top: Float, right: Float, bottom: Float, radius: Float, distance: Float): Offset {
    val straightX = right - left - 2 * radius
    val straightY = bottom - top - 2 * radius
    val arc = (PI * radius / 2).toFloat()
    val quarter = (PI / 2).toFloat()
    val segments: List<Pair<Float, (Float) -> Offset>> = listOf(
        straightX to { t -> Offset(left + radius + t * straightX, top) },
        arc to { t -> Offset(right - radius + sin(t * quarter) * radius, top + radius - cos(t * quarter) * radius) },
        straightY to { t -> Offset(right, top + radius + t * straightY) },
        arc to { t -> Offset(right - radius + cos(t * quarter) * radius, bottom - radius + sin(t * quarter) * radius) },
        straightX to { t -> Offset(right - radius - t * straightX, bottom) },
        arc to { t -> Offset(left + radius - sin(t * quarter) * radius, bottom - radius + cos(t * quarter) * radius) },
        straightY to { t -> Offset(left, bottom - radius - t * straightY) },
        arc to { t -> Offset(left + radius - cos(t * quarter) * radius, top + radius - sin(t * quarter) * radius) },
    )
    val total = segments.sumOf { it.first.toDouble() }.toFloat()
    var rest = ((distance % total) + total) % total
    for ((length, point) in segments) {
        if (rest <= length && length > 0) return point(rest / length)
        rest -= length
    }
    return segments.first().second(0f)
}

private fun Float.modulo(span: Float) = ((this % span) + span) % span

/**
 * Birnen auf einem abgerundeten Rechteck innerhalb der Player-Kante (alle Werte in dp), wie lightLayout im Web:
 * oben/unten auf der Kante, seitlich eingerückt; verteilt auf die sichtbaren Strecken mit Birnen bis ans Grün.
 */
internal fun lightLayout(width: Float, height: Float, lights: ChristmasLightProfile, compact: Boolean,
                         covered: List<Rect> = emptyList()): LightLayout {
    val bulbWidth = if (compact) lights.bulbCompact else lights.bulbWide
    val insetX = max(lights.inset, bulbWidth / 2 + 1)
    val insetY = lights.inset
    val radius = max(0f, ChristmasDeckRadius - insetX)
    val left = insetX
    val top = insetY
    val right = width - insetX
    val bottom = height - insetY
    val perimeter = 2 * (right - left - 2 * radius) + 2 * (bottom - top - 2 * radius) + (2 * PI * radius).toFloat()
    val spacing = if (compact) lights.spacingCompact else lights.spacingWide
    val count = max(8, Math.round(perimeter / spacing))
    val start = (right - left - 2 * radius) / 2
    fun pointAt(distance: Float) = perimeterPoint(left, top, right, bottom, radius, start + distance)
    fun free(distance: Float): Boolean {
        val p = pointAt(distance)
        val box = Rect(p.x - bulbWidth / 2, p.y - bulbWidth * .06f, p.x + bulbWidth / 2, p.y + bulbWidth * lights.bulbAspect)
        return covered.none { box.left < it.right && box.right > it.left && box.top < it.bottom && box.bottom > it.top }
    }
    // Sichtbare Strecken entlang des Umfangs (ab oben Mitte, im Uhrzeigersinn).
    val intervals = mutableListOf<FloatArray>()
    var open: Float? = null
    var distance = 0f
    while (distance < perimeter) {
        val visible = free(distance)
        if (visible && open == null) open = distance
        if (!visible && open != null) { intervals += floatArrayOf(open, distance - .5f); open = null }
        distance += .5f
    }
    open?.let { intervals += floatArrayOf(it, perimeter) }
    if (intervals.size > 1 && intervals.first()[0] == 0f && intervals.last()[1] >= perimeter - 1) {
        val last = intervals.removeAt(intervals.lastIndex)
        intervals[0][0] = last[0] - perimeter
    }
    val places = mutableListOf<Float>()
    if (covered.isEmpty() || (intervals.size == 1 && intervals[0][1] - intervals[0][0] >= perimeter - 1)) {
        for (i in 0 until count) places += i * perimeter / count
    } else {
        for (interval in intervals) {
            val from = interval[0]
            val length = interval[1] - from
            val n = if (length < bulbWidth) 1 else max(2, Math.round(length / spacing) + 1)
            for (i in 0 until n) places += if (n == 1) from + length / 2 else from + i * length / (n - 1)
        }
    }
    val ordered = places.map { it.modulo(perimeter) }.sorted()
    val bulbs = ordered.mapIndexed { index, d -> pointAt(d).let { LightBulb(it.x, it.y, index) } }
    // Das Kabel verbindet alle Fassungen und läuft unter dem Grün in normalem Abstand weiter.
    val anchors = ordered.toMutableList()
    for (i in 0 until count) {
        val d = i * perimeter / count
        val near = ordered.any { abs(it - d) < spacing / 2 || abs(it - d) > perimeter - spacing / 2 }
        if (!near && !free(d)) anchors += d
    }
    anchors.sort()
    val points = anchors.map(::pointAt)
    val spans = points.mapIndexed { i, from ->
        val to = points[(i + 1) % points.size]
        LightSpan(from, Offset((from.x + to.x) / 2, min((from.y + to.y) / 2 + lights.sag, height - 1)), to)
    }
    return LightLayout(bulbs, spans, count)
}

/** Fläche einer hängenden Birne: Fassung am Kabelpunkt, Glas darunter. */
internal fun bulbBounds(bulb: LightBulb, bulbWidth: Float, aspect: Float = 1.4f) =
    Rect(bulb.x - bulbWidth / 2, bulb.y - bulbWidth * .06f, bulb.x + bulbWidth / 2, bulb.y - bulbWidth * .06f + bulbWidth * aspect)

/** Dichtes Grün einer Eckgirlande: oberer Arm und seitlicher Arm (wie garlandCover im Web). */
internal fun garlandCover(box: Rect, mirrored: Boolean): List<Rect> =
    listOf(floatArrayOf(0f, 0f, 1f, .4f), floatArrayOf(0f, 0f, .3f, 1f)).map { arm ->
        val a = if (mirrored) 1 - arm[2] else arm[0]
        val b = if (mirrored) 1 - arm[0] else arm[2]
        Rect(box.left + a * box.width, box.top + arm[1] * box.height, box.left + b * box.width, box.top + arm[3] * box.height)
    }

/** Abdeckung der beiden oberen Girlanden; unten laufen die Lampen unter den Zweigen durch. */
internal fun topGarlandsCover(width: Float, garlandWidth: Float): List<Rect> {
    val height = garlandWidth / GarlandAspect
    return garlandCover(Rect(0f, 0f, garlandWidth, height), mirrored = false) +
        garlandCover(Rect(width - garlandWidth, 0f, width, height), mirrored = true)
}

private fun bulbResources(color: String) = when (color) {
    "rot" -> R.drawable.xmas_birne_rot_aus to R.drawable.xmas_birne_rot_an
    "gruen" -> R.drawable.xmas_birne_gruen_aus to R.drawable.xmas_birne_gruen_an
    "bernstein" -> R.drawable.xmas_birne_bernstein_aus to R.drawable.xmas_birne_bernstein_an
    "eisblau" -> R.drawable.xmas_birne_eisblau_aus to R.drawable.xmas_birne_eisblau_an
    else -> R.drawable.xmas_birne_warmweiss_aus to R.drawable.xmas_birne_warmweiss_an
}

/** Lichthof-Farbe je Glasfarbe (wie --halo im Web). */
internal fun haloColor(color: String) = when (color) {
    "rot" -> Color(0xFFFF4A3D)
    "gruen" -> Color(0xFF4DFF6E)
    "bernstein" -> Color(0xFFFFAB3D)
    "eisblau" -> Color(0xFF8FDCFF)
    else -> Color(0xFFFFCF8A)
}

@Composable
internal fun ChristmasLights(modifier: Modifier, scene: ChristmasScene, compact: Boolean, garlandWidth: Float, mode: RadioHaloMode) {
    val lights = scene.lights
    val images = lights.colors.associateWith { color ->
        val (off, on) = bulbResources(color)
        ImageBitmap.imageResource(off) to ImageBitmap.imageResource(on)
    }
    val cable = ImageBitmap.imageResource(R.drawable.xmas_kabel)
    val clock = remember { mutableLongStateOf(0L) }
    // Endlos-Bildtakt, den Tests und Systemeinstellungen als ruhende Endlosanimation behandeln.
    if (mode == RadioHaloMode.ANIMATED) LaunchedEffect(Unit) {
        val start = withInfiniteAnimationFrameMillis { it }
        while (true) withInfiniteAnimationFrameMillis { clock.longValue = it - start }
    }
    Box(modifier.testTag("christmas-lights").graphicsLayer().drawWithCache {
        val unit = density
        val widthDp = size.width / unit
        val heightDp = size.height / unit
        val layout = lightLayout(widthDp, heightDp, lights, compact, topGarlandsCover(widthDp, garlandWidth))
        val bulbWidth = if (compact) lights.bulbCompact else lights.bulbWide
        val timings = layout.bulbs.map { twinkleTiming(it.index, lights) }
        val colors = layout.bulbs.map { lights.colors[it.index % lights.colors.size] }
        val halos = lights.colors.associateWith { color ->
            val tint = haloColor(color)
            Brush.radialGradient(0f to tint.copy(alpha = .42f), .34f to tint.copy(alpha = .17f), .68f to tint.copy(alpha = 0f),
                center = Offset.Zero, radius = 1f)
        }
        val cablePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        val bulbPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        onDrawBehind {
            drawCable(layout.spans, cable, if (compact) lights.cableCompact else lights.cableWide, unit, cablePaint)
            layout.bulbs.forEachIndexed { i, bulb ->
                val box = bulbBounds(bulb, bulbWidth, lights.bulbAspect)
                val (off, on) = images.getValue(colors[i])
                drawBulb(off, box, unit, 1f, bulbPaint)
                val strength = when (mode) {
                    RadioHaloMode.OFF -> 0f
                    RadioHaloMode.STATIC -> lights.rest
                    RadioHaloMode.ANIMATED -> twinkleOpacity(clock.longValue, timings[i], lights.dim)
                }
                if (strength > 0f) {
                    val center = Offset(box.center.x * unit, (box.top + box.height * .67f) * unit)
                    val radius = bulbWidth * 2.1f * unit
                    withTransform({ translate(center.x, center.y); scale(radius, radius, pivot = Offset.Zero) }) {
                        drawCircle(halos.getValue(colors[i]), radius = 1f, center = Offset.Zero, alpha = strength, blendMode = BlendMode.Screen)
                    }
                    drawBulb(on, box, unit, strength, bulbPaint)
                }
            }
        }
    }) {
        // Kennung für Tests: Die Birnen leuchten nur während der Wiedergabe.
        if (mode != RadioHaloMode.OFF) Box(Modifier.matchParentSize().testTag("christmas-lights-glow"))
    }
}

private fun DrawScope.drawBulb(image: ImageBitmap, box: Rect, unit: Float, alpha: Float, paint: Paint) {
    paint.alpha = (alpha * 255).roundToInt().coerceIn(0, 255)
    drawIntoCanvas {
        it.nativeCanvas.drawBitmap(image.asAndroidBitmap(), null,
            RectF(box.left * unit, box.top * unit, box.right * unit, box.bottom * unit), paint)
    }
}

/** Legt das kachelbare Kabelfoto abschnittsweise entlang der Bögen (wie drawCable in xmas-frame.js). */
private fun DrawScope.drawCable(spans: List<LightSpan>, tile: ImageBitmap, thickness: Float, unit: Float, paint: Paint) {
    val bitmap = tile.asAndroidBitmap()
    val drawnHeight = thickness * 1.24f * unit
    val scale = drawnHeight / bitmap.height
    val tileLength = bitmap.width * scale
    var travelled = 0f
    drawIntoCanvas { canvas ->
        val native = canvas.nativeCanvas
        for (span in spans) {
            val from = span.from * unit
            val control = span.control * unit
            val to = span.to * unit
            val rough = (from - control).getDistance() + (to - control).getDistance()
            val steps = max(2, ceil(rough / (3 * unit)).toInt())
            var previous = from
            for (step in 1..steps) {
                val t = step.toFloat() / steps
                val point = Offset(
                    (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * control.x + t * t * to.x,
                    (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * control.y + t * t * to.y,
                )
                val length = hypot(point.x - previous.x, point.y - previous.y)
                native.save()
                native.translate(previous.x, previous.y)
                native.rotate(Math.toDegrees(atan2(point.y - previous.y, point.x - previous.x).toDouble()).toFloat())
                var drawn = 0f
                val total = length + .6f * unit
                while (drawn < total) {
                    val offset = (travelled + drawn) % tileLength
                    val chunk = min(total - drawn, tileLength - offset)
                    native.drawBitmap(bitmap, android.graphics.Rect((offset / scale).toInt(), 0,
                        ((offset + chunk) / scale).roundToInt().coerceAtMost(bitmap.width), bitmap.height),
                        RectF(drawn, -drawnHeight / 2, drawn + chunk, drawnHeight / 2), paint)
                    drawn += chunk
                }
                native.restore()
                travelled += length
                previous = point
            }
        }
    }
}
