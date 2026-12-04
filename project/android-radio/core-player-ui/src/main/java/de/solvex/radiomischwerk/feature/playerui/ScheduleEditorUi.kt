package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.RadioPageIntroduction
import de.solvex.radiomischwerk.model.*
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
private fun EditorTheme(content: @Composable () -> Unit) {
    val palette = LocalRadioPalette.current
    val base = MaterialTheme.typography
    val font = de.solvex.radiomischwerk.design.OutfitFontFamily
    MaterialTheme(colorScheme = darkColorScheme(primary = palette.action, onPrimary = palette.canvas,
        secondary = palette.action, onSecondary = palette.canvas, background = palette.canvas, onBackground = palette.text,
        surface = palette.surface, onSurface = palette.text, surfaceVariant = palette.raised, onSurfaceVariant = palette.muted,
        surfaceContainer = palette.surface, surfaceContainerHigh = palette.raised, outline = palette.line,
        error = palette.warning, onError = palette.canvas),
        typography = base.copy(bodyLarge = base.bodyLarge.copy(fontFamily = font), bodyMedium = base.bodyMedium.copy(fontFamily = font),
            bodySmall = base.bodySmall.copy(fontFamily = font), titleLarge = base.titleLarge.copy(fontFamily = font),
            titleMedium = base.titleMedium.copy(fontFamily = font), labelLarge = base.labelLarge.copy(fontFamily = font))) {
        CompositionLocalProvider(LocalContentColor provides palette.text, content = content)
    }
}

@Composable
fun ScheduleEditorPage(editor: ScheduleEditorViewModel, public: PublicRadioRepository?, pageText: PublicPageContent?) = EditorTheme {
    val state by editor.ui.collectAsState()
    val session by editor.session.collectAsState()
    Column(Modifier.fillMaxSize()) {
        if (state.draft != null) ScheduleEditorForm(editor)
        else {
            ScheduleEditorStatus(editor)
            val editable = state.editing && session.allowed && !state.busy && !state.pending
            RadioNavigationPageContent(RadioNavigationPage.SCHEDULE, public, pageText,
                onNewEntry = if (!editable) null else { plan, day -> editor.openDraft(plan, null, day) },
                onEditEntry = if (!editable) null else { plan, entry -> editor.openDraft(plan, entry, entry.date) })
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScheduleEditorAccount(editor: ScheduleEditorViewModel, onOpenEditor: () -> Unit) {
    EditorTheme { ScheduleEditorAccountContent(editor, onOpenEditor) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScheduleEditorAccountContent(editor: ScheduleEditorViewModel, onOpenEditor: () -> Unit) {
    val state by editor.ui.collectAsState()
    val session by editor.session.collectAsState()
    var menu by remember { mutableStateOf(false) }
    val palette = LocalRadioPalette.current
    Box {
        TooltipBox(positionProvider = TooltipDefaults.rememberTooltipPositionProvider(),
            tooltip = { PlainTooltip { Text(stringResource(R.string.editor_account)) } }, state = rememberTooltipState()) {
            IconButton(onClick = { if (session.signedIn) menu = true else editor.openLogin() },
                modifier = Modifier.size(48.dp).testTag("editor-account"), enabled = !state.busy) {
                Image(painterResource(de.solvex.radiomischwerk.core.design.R.drawable.ic_editor_account),
                    contentDescription = stringResource(R.string.editor_account), colorFilter = ColorFilter.tint(palette.action), modifier = Modifier.size(24.dp))
            }
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            DropdownMenuItem(text = { Text(stringResource(if (state.editing) R.string.editor_stop else R.string.editor_start)) },
                enabled = !state.busy && session.allowed,
                onClick = { menu = false; if (state.editing) editor.stopEditing() else editor.startEditing(onOpenEditor) })
            if (!session.allowed) DropdownMenuItem(text = { Text(stringResource(R.string.editor_check_access)) },
                enabled = !state.busy, onClick = { menu = false; editor.refreshAccess() })
            if (state.pending) DropdownMenuItem(text = { Text(stringResource(R.string.editor_recover)) },
                enabled = !state.busy && session.allowed, onClick = { menu = false; editor.recover() })
            DropdownMenuItem(text = { Text(stringResource(R.string.editor_signout)) }, enabled = !state.busy,
                onClick = { menu = false; editor.signOut() })
        }
    }
}

@Composable
fun ScheduleEditorDialogs(editor: ScheduleEditorViewModel) {
    EditorTheme { ScheduleEditorDialogContent(editor) }
}

@Composable
private fun ScheduleEditorDialogContent(editor: ScheduleEditorViewModel) {
    val state by editor.ui.collectAsState()
    if (state.loginOpen) {
        var email by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        AlertDialog(onDismissRequest = { if (!state.busy) { password = ""; editor.closeLogin() } },
            title = { Text(stringResource(R.string.editor_login)) },
            text = { Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(email, { email = it }, label = { Text(stringResource(R.string.editor_email)) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), singleLine = true, enabled = !state.busy,
                    modifier = Modifier.fillMaxWidth().testTag("editor-email"))
                OutlinedTextField(password, { password = it }, label = { Text(stringResource(R.string.editor_password)) },
                    visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    singleLine = true, enabled = !state.busy, modifier = Modifier.fillMaxWidth().testTag("editor-password"))
                state.problem?.let { Text(editorProblemText(it), color = LocalRadioPalette.current.warning) }
                if (state.busy) CircularProgressIndicator(Modifier.size(24.dp))
            } }, confirmButton = { TextButton(enabled = !state.busy && email.isNotBlank() && password.isNotEmpty(),
                onClick = { editor.signIn(email, password); password = "" }, modifier = Modifier.testTag("editor-signin")) { Text(stringResource(R.string.editor_login)) } },
            dismissButton = { TextButton(enabled = !state.busy, onClick = { password = ""; editor.closeLogin() }) { Text(stringResource(R.string.editor_cancel)) } })
    }
    if (state.discardPrompt) AlertDialog(onDismissRequest = editor::keepDraft,
        title = { Text(stringResource(R.string.editor_unsaved)) }, text = { Text(stringResource(R.string.editor_unsaved_body)) },
        confirmButton = { TextButton(onClick = editor::discardDraft) { Text(stringResource(R.string.editor_discard)) } },
        dismissButton = { TextButton(onClick = editor::keepDraft) { Text(stringResource(R.string.editor_continue)) } })
    if (state.deletePrompt) AlertDialog(onDismissRequest = editor::cancelDelete,
        title = { Text(stringResource(R.string.editor_delete_confirm)) },
        text = { state.draft?.entry?.let { Text(entrySummary(it)) } },
        confirmButton = { TextButton(onClick = { editor.save(delete = true) }) { Text(stringResource(R.string.editor_delete)) } },
        dismissButton = { TextButton(onClick = editor::cancelDelete) { Text(stringResource(R.string.editor_cancel)) } })
    if (!state.loginOpen && !state.editing && state.problem != null) AlertDialog(onDismissRequest = editor::clearProblem,
        title = { Text(stringResource(R.string.editor_account)) }, text = { Text(editorProblemText(checkNotNull(state.problem))) },
        confirmButton = { TextButton(onClick = editor::clearProblem) { Text(stringResource(R.string.editor_close)) } })
}

@Composable
fun ScheduleEditorStatus(editor: ScheduleEditorViewModel) {
    val state by editor.ui.collectAsState()
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (state.editing) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(stringResource(R.string.editor_mode), modifier = Modifier.weight(1f), color = LocalRadioPalette.current.action)
            TextButton(onClick = editor::stopEditing, enabled = !state.busy) { Text(stringResource(R.string.editor_stop_short)) }
        }
        if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        state.problem?.let { Text(editorProblemText(it), color = LocalRadioPalette.current.warning) }
        if (state.saved) Text(stringResource(R.string.editor_saved), color = LocalRadioPalette.current.action)
        if (state.pending) Button(onClick = editor::recover, enabled = !state.busy) { Text(stringResource(R.string.editor_recover)) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScheduleEditorForm(editor: ScheduleEditorViewModel) {
    val state by editor.ui.collectAsState()
    val draft = state.draft ?: return
    val entry = draft.entry
    val enabled = !state.busy && !state.pending
    var calendar by remember { mutableStateOf(false) }
    val formatter = remember { DateTimeFormatter.ofPattern("EEEE, dd.MM.uuuu", Locale.GERMAN) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RadioPageIntroduction(stringResource(if (entry.id.isBlank()) R.string.editor_new else R.string.editor_edit), "")
        ScheduleEditorStatus(editor)
        OutlinedButton(onClick = { calendar = true }, enabled = enabled, modifier = Modifier.fillMaxWidth().testTag("editor-date")) {
            Text(stringResource(R.string.editor_date_value, LocalDate.parse(entry.date).format(formatter)))
        }
        if (entry.timing == "fixed") {
            EditorChoice(stringResource(R.string.editor_begin), entry.start, (0..23).map { "%02d:00".format(Locale.ROOT, it) }, enabled) { editor.change(entry.copy(start = it)) }
            EditorChoice(stringResource(R.string.editor_end), entry.end, (0..23).map { "%02d:00".format(Locale.ROOT, it) }, enabled) { editor.change(entry.copy(end = it)) }
            if (entry.end < entry.start) Text(stringResource(R.string.editor_next_day), color = LocalRadioPalette.current.muted)
        } else Text(stringResource(R.string.editor_preserved_time, if (entry.timing == "allDay") stringResource(R.string.public_schedule_all_day) else entry.start + " – …"))
        EditorChoice(stringResource(R.string.editor_moderation), entry.moderator, state.moderators, enabled) { editor.change(entry.copy(moderator = it)) }
        OutlinedTextField(entry.topic.orEmpty(), { if (it.length <= 80) editor.change(entry.copy(topic = it)) },
            enabled = enabled, label = { Text(stringResource(R.string.editor_topic)) }, supportingText = { Text("${entry.topic.orEmpty().length}/80") },
            modifier = Modifier.fillMaxWidth().testTag("editor-topic"), minLines = 2)
        if (state.problem == EditorProblem.CONFLICT && state.conflictPlan == null) OutlinedButton(onClick = editor::loadConflict, enabled = enabled) {
            Text(stringResource(R.string.editor_load_conflict))
        }
        state.conflictPlan?.let { plan ->
            Text(stringResource(R.string.editor_latest))
            val latest = plan.entries.find { it.id == entry.id }
            Text(latest?.let { entrySummary(it) } ?: stringResource(if (entry.id.isBlank()) R.string.editor_new else R.string.editor_missing))
            if (latest != null || entry.id.isBlank()) Button(onClick = editor::applyConflict, enabled = enabled) { Text(stringResource(R.string.editor_apply_conflict)) }
        }
        Button(onClick = { editor.save() }, enabled = enabled && state.problem != EditorProblem.CONFLICT && state.problem != EditorProblem.NOT_FOUND,
            modifier = Modifier.fillMaxWidth().testTag("editor-save")) { Text(stringResource(R.string.editor_save)) }
        if (entry.id.isNotBlank()) OutlinedButton(onClick = editor::requestDelete, enabled = enabled,
            modifier = Modifier.fillMaxWidth().testTag("editor-delete")) { Text(stringResource(R.string.editor_delete)) }
        TextButton(onClick = { editor.leave {} }, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.editor_back)) }
    }
    if (calendar) {
        val monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY)
        val picker = rememberDatePickerState(initialSelectedDateMillis = LocalDate.parse(entry.date).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean {
                    val date = Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate()
                    return date >= monday.minusWeeks(1) && date <= monday.plusWeeks(1).plusDays(6)
                }
            })
        DatePickerDialog(onDismissRequest = { calendar = false }, confirmButton = { TextButton(onClick = {
            picker.selectedDateMillis?.let { editor.change(entry.copy(date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString())) }; calendar = false
        }) { Text(stringResource(R.string.editor_select)) } }, dismissButton = { TextButton(onClick = { calendar = false }) { Text(stringResource(R.string.editor_cancel)) } }) {
            DatePicker(state = picker)
        }
    }
}

@Composable
private fun EditorChoice(label: String, value: String, options: List<String>, enabled: Boolean, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth()) {
        OutlinedButton(onClick = { open = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            Text("$label: ${value.ifBlank { stringResource(R.string.editor_select) }}")
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, modifier = Modifier.heightIn(max = 280.dp)) {
            options.forEach { option -> DropdownMenuItem(text = { Text(option) }, onClick = { open = false; onSelect(option) }) }
        }
    }
}
private fun entrySummary(entry: PublicScheduleEntry) = listOf(entry.date,
    if (entry.timing == "fixed") "${entry.start} – ${entry.end}" else entry.start, entry.moderator, entry.topic.orEmpty()).joinToString("\n")

@Composable
private fun editorProblemText(problem: EditorProblem): String = stringResource(when (problem) {
    EditorProblem.NOT_AUTHORIZED -> R.string.editor_not_authorized
    EditorProblem.LOGIN -> R.string.editor_login_failed
    EditorProblem.NETWORK -> R.string.editor_network
    EditorProblem.CONFLICT -> R.string.editor_conflict
    EditorProblem.INVALID -> R.string.editor_invalid
    EditorProblem.UNCERTAIN -> R.string.editor_uncertain
    EditorProblem.NOT_FOUND -> R.string.editor_missing
    EditorProblem.UNCONFIGURED -> R.string.editor_unconfigured
})
