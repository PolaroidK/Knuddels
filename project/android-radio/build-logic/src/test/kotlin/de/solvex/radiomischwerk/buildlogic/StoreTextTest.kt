package de.solvex.radiomischwerk.buildlogic

import org.junit.Assert.assertEquals
import org.junit.Test

class StoreTextTest {
    @Test fun descriptionKeepsParagraphsAndWrappedBulletsWithoutDeveloperSetup() {
        assertEquals("Musik für\n\n- Wünsche gemeinsam abgeben", descriptionText("""
            # Radio
            ## Beschreibung
            Musik **für**

            - Wünsche gemeinsam
              [abgeben](https://example.invalid)
            ## Entwicklung
            Nicht ausliefern
        """.trimIndent()))
    }

    @Test fun changelogIncludesOnlyCurrentChangesAndKeepsUmlauts() {
        assertEquals("- Grüße und Wünsche bleiben erhalten.", changelogText("""
            # Änderungen
            ## 1.0 – 2026-11-21
            - **Grüße** und Wünsche
              bleiben erhalten.
            ## 0.9 – 2026-10-01
            - Alter Stand
        """.trimIndent()))
    }

    @Test fun emptyCurrentVersionDoesNotResurrectOlderChanges() {
        assertEquals("", changelogText("## 1.0\n\n## 0.9\n- Alter Stand"))
    }

    @Test fun missingSectionsProduceNoOptionalAsset() {
        assertEquals("", descriptionText("# Radio\nEinleitung ohne Store-Abschnitt"))
        assertEquals("", changelogText("# Änderungen ohne Version"))
    }
}
