package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId

class ScheduleEditorUiTest {
    @get:Rule val compose = createComposeRule()
    private val monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY).toString()
    private val day = LocalDate.now(ZoneId.of("Europe/Berlin")).toString()
    private val plan = MutableStateFlow(PublicDataState(PublicSchedule(monday, true, 0, emptyList())))
    private val public = object : PublicRadioRepository {
        override val team = MutableStateFlow(PublicDataState<PublicTeam>())
        override fun schedule(monday: String) = plan
        override suspend fun getSchedule(monday: String) = checkNotNull(plan.value.data)
        override suspend fun getTeam() = PublicTeam(true, 0, emptyList())
        override fun setForeground(visible: Boolean) {}
    }
    private val repository = object : ScheduleEditorRepository {
        override val session = MutableStateFlow(EditorSession())
        override suspend fun checkAccess() {}
        override suspend fun signIn(email: String, password: String) { session.value = EditorSession(true, true) }
        override fun signOut() { session.value = EditorSession() }
        override suspend fun loadWeek(week: String) = checkNotNull(plan.value.data)
        override suspend fun moderators() = listOf("Beispielmoderation")
        override fun hasPendingChange() = false
        override suspend fun recover(): ScheduleSaved? = null
        override suspend fun submit(change: ScheduleChange): ScheduleSaved {
            val current = checkNotNull(plan.value.data)
            val entries = current.entries.filter { it.id != change.id }.toMutableList()
            if (change.operation == "save") entries += checkNotNull(change.entry).copy(id = change.id ?: "mw_test")
            plan.value = PublicDataState(current.copy(revision = current.revision!! + 1, entries = entries))
            return ScheduleSaved(change.week, current.revision!! + 1)
        }
    }
    private fun capture(name: String, dialog: Boolean = false) {
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") != "true") return
        val variant = InstrumentationRegistry.getArguments().getString("captureVariant").orEmpty()
        val file = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null), "screenshots/android-editor-$name$variant.png")
        file.parentFile?.mkdirs()
        file.outputStream().use { (if (dialog) compose.onNode(isDialog()) else compose.onRoot()).captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    @Test fun secretLoginEditingDiscardSaveDeleteExitAndLogout() {
        val editor = ScheduleEditorViewModel(repository, public)
        var route by mutableStateOf("start")
        compose.setContent { RadioMischWerkDesign {
            val state by editor.ui.collectAsState(); val session by editor.session.collectAsState()
            PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {}, currentPage = de.solvex.radiomischwerk.model.RadioPage.fromKey(route) ?: de.solvex.radiomischwerk.model.RadioPage.START, onNavigate = { page -> editor.leave { route = page.key } },
                onBrandTap = editor::tapBrand,
                headerActions = if (state.unlocked || session.signedIn) ({ ScheduleEditorAccount(editor) { route = "sendeplan" } }) else null,
                pageContent = { ScheduleEditorPage(editor, public, null) })
            ScheduleEditorDialogs(editor)
        } }
        compose.onNodeWithTag("editor-account").assertDoesNotExist()
        repeat(5) { compose.onNodeWithTag("brand-mischwerk").performClick() }
        repeat(5) { compose.onNodeWithTag("brand-radio").performClick() }
        compose.onNodeWithTag("editor-account").assertIsDisplayed().performClick()
        capture("login", true)
        compose.onNodeWithTag("editor-email").performTextInput("sendeplan@example.invalid")
        compose.onNodeWithTag("editor-password").performTextInput("Testpasswort")
        compose.onNodeWithTag("editor-signin").performClick()
        compose.onNodeWithTag("editor-account").performClick()
        compose.onNodeWithText("Sendeplan bearbeiten").performClick()
        compose.onNodeWithTag("schedule-new").performScrollTo().performClick()
        compose.onNodeWithTag("editor-topic").performTextInput("Grüße aus dem Teststudio")
        androidx.test.espresso.Espresso.closeSoftKeyboard()
        compose.onNodeWithText("Wer spielt?: Auswählen").performScrollTo().performClick()
        compose.onNodeWithText("Beispielmoderation").performClick()
        compose.onNodeWithTag("editor-date").performScrollTo()
        capture("form")
        compose.onNodeWithText("Beenden").performScrollTo().performClick()
        compose.onNodeWithText("Ungespeicherte Änderungen").assertIsDisplayed()
        compose.onNodeWithText("Weiter bearbeiten").performClick()
        compose.onNodeWithTag("editor-save").performScrollTo().performClick()
        compose.onNodeWithText("Sendeplan gespeichert.").assertIsDisplayed()
        capture("saved")
        compose.onNodeWithTag("schedule-edit-mw_test").performScrollTo().performClick()
        compose.onNodeWithTag("editor-delete").performScrollTo().performClick()
        compose.onNodeWithText("Diese Sendung löschen?").assertIsDisplayed()
        capture("delete", true)
        compose.onNode(hasText("Sendung löschen") and hasAnyAncestor(isDialog())).performClick()
        compose.onNodeWithText("Sendeplan gespeichert.").assertIsDisplayed()
        assertTrue(plan.value.data!!.entries.isEmpty())
        compose.onNodeWithText("Beenden").performClick()
        assertFalse(editor.ui.value.editing); assertTrue(repository.session.value.allowed)
        compose.onNodeWithTag("editor-account").performClick()
        compose.onNodeWithText("Abmelden").performClick()
        compose.onNodeWithTag("editor-account").assertDoesNotExist()
    }
}
