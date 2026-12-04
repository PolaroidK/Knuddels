package de.solvex.radiomischwerk.design

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.sqrt

/** Genau zwei vollständige Diagonalen; kurze Flächen nutzen die reservierten Materialränder. */
fun radioWorkshopLines(size: Size, occupied: List<Rect>, density: Float, cornerRadius: Float): List<RadioWorkshopLine> {
    val edge = 4f * density
    val padding = 6f * density
    val minimum = 12f * density
    if (size.width <= edge * 2 || size.height <= edge * 2) return emptyList()
    val rectangles = occupied.map { it.inflate(padding) }
    data class Candidate(val c: Float, val top: Float, val bottom: Float) {
        val span get() = bottom - top
        val centreX get() = c - (top + bottom) / 2
    }
    val candidates = mutableListOf<Candidate>()
    val intercepts = mutableSetOf<Float>()
    var intercept = edge * 2
    while (intercept <= size.width + size.height - edge * 2) {
        intercepts += intercept
        intercept += 4f * density
    }
    rectangles.forEach { intercepts += it.left + it.top - density; intercepts += it.right + it.bottom + density }
    intercepts.forEach { c ->
        var top = maxOf(edge, c - size.width + edge)
        var bottom = minOf(size.height - edge, c - edge)
        val radius = minOf(cornerRadius * density, size.width / 2, size.height / 2)
        fun inside(y: Float): Boolean {
            val x = c - y
            if ((x >= radius && x <= size.width - radius) || (y >= radius && y <= size.height - radius)) return true
            return hypot(if (x < radius) x-radius else x-size.width+radius,
                if (y < radius) y-radius else y-size.height+radius) <= radius-edge
        }
        val middle = (top + bottom) / 2
        if (!inside(middle)) return@forEach
        if (!inside(top)) {
            var a = top; var b = middle
            repeat(16) { val m = (a+b)/2; if (inside(m)) b=m else a=m }
            top = b
        }
        if (!inside(bottom)) {
            var a = middle; var b = bottom
            repeat(16) { val m = (a+b)/2; if (inside(m)) a=m else b=m }
            bottom = a
        }
        if (bottom-top < minimum) return@forEach
        val cuts = rectangles.map { maxOf(top,it.top,c-it.right) to minOf(bottom,it.bottom,c-it.left) }
            .filter { it.second > it.first }.sortedBy { it.first }
        var cursor = top
        (cuts + (bottom to bottom)).forEach { (a,b) ->
            if (a-cursor >= minimum) candidates += Candidate(c,cursor,a)
            cursor = maxOf(cursor,b)
        }
    }
    val selected = mutableListOf<Candidate>()
    listOf(size.width * .22f, size.width * .78f).forEach { target ->
        val side = if (target < size.width/2) -1 else 1
        val choice = candidates.filter { line ->
            (line.centreX-size.width/2)*side >= size.width*.02f &&
                selected.all { abs(it.c-line.c)/sqrt(2f) >= 16f*density }
        }.maxByOrNull { it.span-abs(it.centreX-target)*.16f }
        choice?.let(selected::add)
    }
    return selected.map { RadioWorkshopLine(Offset(it.c-it.bottom,it.bottom),Offset(it.c-it.top,it.top)) }
}
