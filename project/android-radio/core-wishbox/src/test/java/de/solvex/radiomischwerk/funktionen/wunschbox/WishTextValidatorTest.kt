package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.feature.wishbox.*
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WishTextValidatorTest {
    @Test fun detectsCommonLinksAndDomains() {
        listOf("https://example.com/song", "www.example.com", "example.com", "x.com/name", "t.co/abc", "192.168.1.8")
            .forEach { assertTrue(it, WishTextValidator.containsLink(it)) }
    }

    @Test fun detectsDisguisedLinks() {
        assertTrue(WishTextValidator.containsLink("example\u200B.com"))
        assertTrue(WishTextValidator.containsLink("example。com"))
        assertTrue(WishTextValidator.containsLink("example%2Ecom"))
        assertTrue(WishTextValidator.containsLink("spotify:track:123"))
    }

    @Test fun allowsNormalSongTextAndLiteralPlus() {
        listOf("a-ha – Take On Me", "AC/DC - Highway to Hell", "Artist + Artist", "100% Pure Love")
            .forEach { assertFalse(it, WishTextValidator.containsLink(it)) }
    }
}
