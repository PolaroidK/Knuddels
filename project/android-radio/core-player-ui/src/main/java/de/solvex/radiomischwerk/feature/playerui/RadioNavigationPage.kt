package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.FrauncesFontFamily
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioPageWinterDecoration
import de.solvex.radiomischwerk.model.PublicRadioRepository
import de.solvex.radiomischwerk.model.PublicDataState
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicScheduleEntry
import de.solvex.radiomischwerk.model.PublicTeam
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

enum class RadioNavigationPage { SCHEDULE, TEAM }

@Composable
fun RadioNavigationPageContent(page: RadioNavigationPage, dataSource: PublicRadioRepository?, pageText: de.solvex.radiomischwerk.model.PublicPageContent? = null,
    onNewEntry: ((PublicSchedule, String) -> Unit)? = null,
    onEditEntry: ((PublicSchedule, PublicScheduleEntry) -> Unit)? = null) {
    val palette = LocalRadioPalette.current
    val title = pageText?.heading ?: stringResource(
        when (page) {
            RadioNavigationPage.SCHEDULE -> R.string.page_schedule_title
            RadioNavigationPage.TEAM -> R.string.page_team_title
        },
    )
    val description = pageText?.intro ?: stringResource(
        when (page) {
            RadioNavigationPage.SCHEDULE -> R.string.page_schedule_description
            RadioNavigationPage.TEAM -> R.string.page_team_description
        },
    )
    var selectedDayIso by rememberSaveable { mutableStateOf(todayIso()) }
    val currentMonday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY)
    val selectedDay = remember(selectedDayIso, currentMonday) {
        LocalDate.parse(selectedDayIso).coerceIn(currentMonday.minusWeeks(1), currentMonday.plusWeeks(1).plusDays(6))
    }
    val weekMonday = remember(selectedDay) { selectedDay.with(DayOfWeek.MONDAY) }
    val scheduleFlow = remember(dataSource, weekMonday) {
        dataSource?.schedule(weekMonday.toString()) ?: MutableStateFlow(PublicDataState<PublicSchedule>())
    }
    val teamFlow = remember(dataSource) { dataSource?.team ?: MutableStateFlow(PublicDataState<PublicTeam>()) }
    val scheduleState by scheduleFlow.collectAsState()
    val teamState by teamFlow.collectAsState()
    val schedule = scheduleState.data
    val team = teamState.data
    val currentState = if (page == RadioNavigationPage.SCHEDULE) scheduleState else teamState
    val hasData = currentState.data != null

    LaunchedEffect(page, weekMonday, dataSource) {
        if (dataSource == null) return@LaunchedEffect
        try {
            when (page) {
                RadioNavigationPage.SCHEDULE -> dataSource.getSchedule(weekMonday.toString())
                RadioNavigationPage.TEAM -> dataSource.getTeam()
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) { /* Der gemeinsame Zustand enthält den Fehler und behält vorhandene Daten. */ }
    }

    BoxWithConstraints(Modifier.fillMaxSize()) {
    val viewportHeight = maxHeight
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
            .heightIn(min = viewportHeight).padding(bottom = if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) 0.dp else 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        de.solvex.radiomischwerk.design.RadioPageIntroduction(title, description, festive = page == RadioNavigationPage.SCHEDULE)
        if (hasData && (currentState.refreshFailed || currentState.fromCache || currentState.isLoading)) {
            Text(stringResource(if (currentState.refreshFailed) R.string.public_data_refresh_failed else R.string.public_data_cached),
                color = palette.muted, fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp)
        }

        when {
            dataSource == null -> PublicInfoMessage(stringResource(R.string.public_data_not_configured))
            !hasData && !currentState.refreshFailed -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = palette.action, strokeWidth = 2.dp)
                Text(stringResource(R.string.public_data_loading), color = palette.muted)
            }
            !hasData && currentState.refreshFailed -> PublicInfoMessage(stringResource(R.string.public_data_unavailable))
            page == RadioNavigationPage.SCHEDULE -> {
                ScheduleControls(
                    selectedDay = selectedDay,
                    currentMonday = currentMonday,
                    onSelectDay = { selectedDayIso = it.toString() },
                )
                val projection = schedule
                if (projection == null || !projection.ready) {
                    PublicInfoMessage(stringResource(R.string.public_schedule_unpublished))
                } else {
                    if (onNewEntry != null) Button(onClick = { onNewEntry(projection, selectedDay.toString()) },
                        modifier = Modifier.testTag("schedule-new")) { Text(stringResource(R.string.editor_new)) }
                    val rows = de.solvex.radiomischwerk.model.scheduleDayRows(projection.entries, selectedDay.toString())
                    if (rows.isEmpty()) PublicInfoMessage(stringResource(R.string.public_schedule_empty))
                    else ScheduleTable(rows, onEditEntry?.let { edit -> { entry -> edit(projection, entry) } })
                }
            }
            else -> {
                val projection = team
                if (projection == null || !projection.ready || projection.profiles.isEmpty()) {
                    PublicInfoMessage(stringResource(R.string.public_team_empty))
                } else {
                    RadioTeamContent(projection.profiles)
                }
            }
        }
        if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) Spacer(Modifier.weight(1f))
        RadioPageWinterDecoration()
    }
    }
}

@Composable
private fun ScheduleControls(selectedDay: LocalDate, currentMonday: LocalDate, onSelectDay: (LocalDate) -> Unit) {
    val firstAllowed = currentMonday.minusWeeks(1)
    val lastAllowed = currentMonday.plusWeeks(1).plusDays(6)
    Column(Modifier.fillMaxWidth().background(LocalRadioPalette.current.surface, RoundedCornerShape(13.dp))
        .border(1.dp, LocalRadioPalette.current.line, RoundedCornerShape(13.dp)), verticalArrangement = Arrangement.spacedBy(0.dp)) {
        Switcher(
            title = selectedDay.format(DateTimeFormatter.ofPattern("EEEE, dd.MM.uuuu", Locale.GERMAN)),
            previousLabel = stringResource(R.string.public_schedule_previous_day), nextLabel = stringResource(R.string.public_schedule_next_day),
            onPrevious = { onSelectDay(selectedDay.minusDays(1)) },
            onNext = { onSelectDay(selectedDay.plusDays(1)) },
            previousEnabled = selectedDay > firstAllowed,
            nextEnabled = selectedDay < lastAllowed,
        )
    }
}

@Composable
private fun Switcher(
    title: String,
    previousLabel: String,
    nextLabel: String,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
    previousEnabled: Boolean,
    nextEnabled: Boolean,
) {
    val palette = LocalRadioPalette.current
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Button(
            onClick = onPrevious,
            enabled = previousEnabled,
            modifier = Modifier.size(48.dp).semantics { contentDescription = previousLabel }, contentPadding = PaddingValues(0.dp),
            colors = ButtonDefaults.buttonColors(containerColor = palette.raised, contentColor = palette.action),
        ) { Text("‹", fontSize = 22.sp) }
        Column(Modifier.weight(1f).padding(horizontal = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title, color = palette.text, fontFamily = OutfitFontFamily, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 22.sp)
        }
        Button(
            onClick = onNext,
            enabled = nextEnabled,
            modifier = Modifier.size(48.dp).semantics { contentDescription = nextLabel }, contentPadding = PaddingValues(0.dp),
            colors = ButtonDefaults.buttonColors(containerColor = palette.raised, contentColor = palette.action),
        ) { Text("›", fontSize = 22.sp) }
    }
}

@Composable
private fun ScheduleTable(rows: List<de.solvex.radiomischwerk.model.ScheduleDayRow>, onEdit: ((PublicScheduleEntry) -> Unit)? = null) {
    val palette = LocalRadioPalette.current
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth()) {
        val stacked = maxWidth < 340.dp || androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.25f
        val timeWidth = 144.dp
        val rangePattern = stringResource(R.string.public_schedule_range)
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(0.dp)) {
            if (!stacked) Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.public_schedule_program), Modifier.weight(1f), color = palette.action,
                    fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold)
                Text(stringResource(R.string.public_schedule_time), Modifier.width(timeWidth), color = palette.action,
                    fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold,
                    textAlign = androidx.compose.ui.text.style.TextAlign.End)
            }
            rows.forEach { row ->
                androidx.compose.material3.HorizontalDivider(color = palette.line)
                val program: @Composable (Modifier) -> Unit = { modifier ->
                    Column(modifier, verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(row.source?.topic?.takeIf(String::isNotBlank) ?: stringResource(if (row.fallback) R.string.public_schedule_autodj_topic else R.string.public_schedule_live), color = palette.action, fontFamily = OutfitFontFamily,
                            fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 24.sp)
                        Text(row.source?.moderator?.takeIf(String::isNotBlank) ?: stringResource(if (row.fallback) R.string.public_schedule_autodj else R.string.public_schedule_moderation), color = palette.muted, fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp)
                        row.source?.takeIf { onEdit != null && !it.id.startsWith("autodj_") }?.let { entry ->
                            androidx.compose.material3.TextButton(onClick = { onEdit?.invoke(entry) }, modifier = Modifier.testTag("schedule-edit-${entry.id}")) {
                                Text(stringResource(R.string.editor_edit), color = palette.action)
                            }
                        }
                    }
                }
                val time: @Composable (Modifier) -> Unit = { modifier ->
                    Text(row.timeLabel(stringResource(R.string.public_schedule_all_day)) { start, end -> String.format(Locale.GERMAN, rangePattern, start, end) }, modifier,
                        color = palette.action, fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp,
                        fontWeight = FontWeight.Medium,
                        textAlign = if (stacked) androidx.compose.ui.text.style.TextAlign.Start else androidx.compose.ui.text.style.TextAlign.End)
                }
                if (stacked) Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)) { time(Modifier.fillMaxWidth()); program(Modifier.fillMaxWidth()) }
                else Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    program(Modifier.weight(1f)); time(Modifier.width(timeWidth))
                }
            }
        }
    }
}

@Composable
private fun PublicInfoMessage(message: String) {
    val palette = LocalRadioPalette.current
    InfoCard { Text(message, color = palette.muted, lineHeight = 22.sp) }
}

@Composable
private fun InfoCard(content: @Composable ColumnScope.() -> Unit) {
    val palette = LocalRadioPalette.current
    Column(
        modifier = Modifier.fillMaxWidth().background(palette.surface, RoundedCornerShape(15.dp))
            .border(BorderStroke(1.dp, palette.line), RoundedCornerShape(15.dp)).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

private fun todayIso(): String = LocalDate.now(ZoneId.of("Europe/Berlin")).toString()
