package de.solvex.radiomischwerk.funktionen.gestaltung

import de.solvex.radiomischwerk.design.*
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Test

class RadioPageLayoutTest {
    @Test fun totalContentGapUsesOneResponsiveSource() {
        assertEquals(40.dp, RadioPageLayout.contentGap(320.dp,640.dp))
        assertEquals(40.dp, RadioPageLayout.contentGap(412.dp,915.dp))
        assertEquals(48.dp, RadioPageLayout.contentGap(448.dp,1050.dp))
        assertEquals(56.dp, RadioPageLayout.contentGap(800.dp,1280.dp))
        assertEquals(24.dp, RadioPageLayout.contentGap(800.dp,360.dp))
    }
}