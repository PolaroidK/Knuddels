package de.solvex.radiomischwerk.design

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.unit.dp

/** Statische Graphitpaneele der Knuddels-Werkhalle, proportional zur tatsächlichen Fläche. */
fun Modifier.radioWorkshopMaterial() = drawWithCache {
    val warm = Brush.radialGradient(listOf(Color(0xFFB99A56).copy(alpha = .075f), Color.Transparent),
        Offset(size.width * .18f, 0f), size.width.coerceAtLeast(size.height) * .6f)
    val cool = Brush.radialGradient(listOf(Color(0xFF708291).copy(alpha = .08f), Color.Transparent),
        Offset(size.width * .82f, size.height * 1.15f), size.width.coerceAtLeast(size.height) * .6f)
    // Gleiche Paneelneigung auf übereinanderstehenden Flächen; Breite führt die Positionen.
    val slope = .4f
    val panels = listOf(.14f to .038f, .42f to .018f, .70f to -.13f).map { (fraction, light) ->
        val x = size.width * fraction
        val path = Path().apply {
            moveTo(x, 0f); lineTo(size.width, 0f); lineTo(size.width, size.height)
            lineTo(x - size.height * slope, size.height); close()
        }
        Triple(path, x, light)
    }
    onDrawBehind {
        drawRect(Color(0xFF141414)); drawRect(warm); drawRect(cool)
        panels.forEach { (path, x, light) ->
            drawPath(path, if (light > 0) Color.White.copy(alpha = light) else Color.Black.copy(alpha = -light))
            drawLine(Color.White.copy(alpha = .05f), Offset(x, 0f), Offset(x - size.height * slope, size.height), 1.dp.toPx())
            drawLine(Color.Black.copy(alpha = .25f), Offset(x + 2.dp.toPx(), 0f), Offset(x - size.height * slope + 2.dp.toPx(), size.height), 2.dp.toPx())
        }
        var y = 2.dp.toPx()
        while (y < size.height) {
            drawLine(Color.White.copy(alpha = .012f), Offset(0f,y), Offset(size.width,y), 1.dp.toPx())
            y += 3.dp.toPx()
        }
    }
}

data class RadioWorkshopLine(val start: Offset, val end: Offset)

/** Zwei versetzte Champagnerreflexe; der Aufrufer liefert ausschließlich freie Linien. */
fun DrawScope.drawRadioWorkshopLights(lines: List<RadioWorkshopLine>, progress: Float) {
    lines.take(2).forEachIndexed { index, line ->
        val delta = line.end - line.start
        val length = delta.getDistance()
        if (length <= 0f) return@forEachIndexed
        val direction = delta / length
        val scale = (length / 120.dp.toPx()).coerceAtMost(1f)
        val lightLength = minOf(96.dp.toPx(), length * .72f)
        val normal = Offset(-direction.y, direction.x) * 12.dp.toPx() * scale
        val clip = Path().apply {
            moveTo((line.start + normal).x, (line.start + normal).y)
            lineTo((line.end + normal).x, (line.end + normal).y)
            lineTo((line.end - normal).x, (line.end - normal).y)
            lineTo((line.start - normal).x, (line.start - normal).y); close()
        }
        clipPath(clip) {
            drawLine(Color(0xFFA57C3A).copy(alpha = .55f), line.start, line.end, 1.dp.toPx())
            val phase = ((progress + index * .5f) % 1f + 1f) % 1f
            val travel = 1f - kotlin.math.abs(2f * phase - 1f)
            val centre = line.start + direction * (lightLength * .625f + travel * (length-lightLength))
            val head = centre + direction * lightLength * .375f
            val tail = centre - direction * lightLength * .625f
            val light = Brush.linearGradient(listOf(Color.Transparent, Color(0xFFE6BF70).copy(alpha = .12f),
                Color(0xFFF5D795).copy(alpha = .6f), Color(0xFFFFF4D7), Color.Transparent), tail, head)
            drawLine(light, tail, head, 9.dp.toPx() * scale, StrokeCap.Round, alpha = .18f)
            drawLine(light, tail, head, (2.4f * scale).coerceAtLeast(.6f).dp.toPx(), StrokeCap.Round)
            drawLine(light, tail, head, (.7f * scale).coerceAtLeast(.35f).dp.toPx(), StrokeCap.Round)
        }
    }
}
