package de.solvex.radiomischwerk.funktionen.gestaltung

import de.solvex.radiomischwerk.design.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import org.junit.Assert.*
import org.junit.Test

class RadioWorkshopGeometryTest {
    @Test fun filledContentAndEverySupportedDensityStillLeaveTwoCompleteFreeLines() {
        for (density in listOf(1f, 1.5f, 2.75f, 3f)) for (width in listOf(200f,320f,360f,412f,840f,1200f)) {
            for (height in listOf(112f,160f,240f)) {
                val size = Size(width*density,height*density)
                val content = Rect(10*density,22*density,(width-10)*density,(height-12)*density)
                val lines = radioWorkshopLines(size,listOf(content),density,21f)
                assertEquals("$width × $height bei Dichte $density",2,lines.size)
                lines.forEach { line ->
                    assertTrue((line.end-line.start).getDistance() >= 12*density*1.414f)
                    for (index in 0..100) {
                        val point = line.start + (line.end-line.start)*(index/100f)
                        assertFalse("Licht über dem Inhalt: $point",content.inflate(5.5f*density).contains(point))
                        assertTrue(point.x >= 3.9f*density && point.x <= size.width-3.9f*density)
                        assertTrue(point.y >= 3.9f*density && point.y <= size.height-3.9f*density)
                    }
                }
                assertTrue(lines[0].start.x < size.width/2)
                assertTrue(lines[1].end.x > size.width/2)
            }
        }
    }
}
