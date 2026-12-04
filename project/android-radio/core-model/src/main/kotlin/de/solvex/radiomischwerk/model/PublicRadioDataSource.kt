package de.solvex.radiomischwerk.model

import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.MutableStateFlow

data class PublicScheduleEntry(
    val id: String,
    val date: String,
    val start: String,
    val end: String,
    val kind: String,
    val timing: String,
    val moderator: String,
    val topic: String?,
    val until: Long? = null,
) {
    constructor(id: Int, date: String, start: String, end: String, kind: String, timing: String,
        moderator: String, topic: String?, until: Long? = null) :
        this(id.toString(), date, start, end, kind, timing, moderator, topic, until)
}

data class PublicSchedule(
    val week: String,
    val ready: Boolean,
    val revision: Int?,
    val entries: List<PublicScheduleEntry>,
)

data class PublicTeamMember(
    val nick: String,
    val id: String = nick,
    val functions: List<String> = listOf("Moderator"),
    val gender: String = "unspecified",
    val about: String = "",
    val music: String = "",
    val photo: String = "",
    val aboutContent: RichContent? = null,
    val musicContent: RichContent? = null,
)

/** Öffentliche Teamprofile aus editorialTeam/current; die Moderatoren-Nickliste gehört nicht zur App-Anzeige. */
data class PublicTeam(
    val ready: Boolean,
    val revision: Int?,
    val profiles: List<PublicTeamMember>,
    val profileRevision: Int? = null,
    val contentRevision: Long? = null,
)

interface PublicRadioDataSource {
    suspend fun getSchedule(monday: String): PublicSchedule
    suspend fun getTeam(): PublicTeam
    suspend fun getPageContent(pageId: String): PublicPageContent = error("Seitentexte sind nicht konfiguriert")
    fun observeContentRevisions(): Flow<PublicContentRevisions> = emptyFlow()
}

data class PublicDataState<T>(
    val data: T? = null,
    val isLoading: Boolean = false,
    val refreshFailed: Boolean = false,
    val updatedAtEpochMillis: Long? = null,
    val fromCache: Boolean = false,
)

/** Geteilte öffentliche Lesedaten; ein Reiterwechsel besitzt keinen eigenen Datenlebenszyklus. */
interface PublicRadioRepository : PublicRadioDataSource {
    suspend fun refreshSchedule(monday: String): PublicSchedule = getSchedule(monday)
    val pages: StateFlow<Map<String, PublicPageContent>> get() = EmptyPublicPages.state
    val team: StateFlow<PublicDataState<PublicTeam>>
    fun schedule(monday: String): StateFlow<PublicDataState<PublicSchedule>>
    fun preload() = Unit
    fun setForeground(visible: Boolean)
}

private object EmptyPublicPages { val state = MutableStateFlow<Map<String, PublicPageContent>>(emptyMap()) }

/** Verdrahtung der öffentlichen Lesedaten für App und isolierte UI-Prüfungen. */
interface PublicRadioDependencies {
    val publicRadioDataSource: PublicRadioDataSource?
    val publicRadioRepository: PublicRadioRepository? get() = publicRadioDataSource as? PublicRadioRepository
}
