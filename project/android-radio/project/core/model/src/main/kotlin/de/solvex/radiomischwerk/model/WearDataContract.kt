package de.solvex.radiomischwerk.model

/**
 * Gemeinsamer Data-Layer-Vertrag zwischen Smartphone-App und Wear-Begleitapp.
 *
 * Pfade, Schlüssel und Wertkodierungen sind ein Drahtformat für bereits installierte
 * Gegenstellen: Sie bleiben byte- beziehungsweise wertgleich. Zustände werden über
 * ausdrückliche Tabellen kodiert und nicht über Enum.name, damit eine Umbenennung im
 * Code das Format nicht still verändert.
 */
object WearDataContract {
    /** Data Item des Smartphones mit dem aktuellen Playerzustand. */
    const val PLAYER_STATE_PATH = "/player/state"

    /** Data Item des Smartphones mit dem zuletzt eigenen Wunsch. */
    const val WISH_STATE_PATH = "/wish/active"

    /** Nachricht der Uhr an das Smartphone; Nutzlast leer. Der Manifestfilter der App nennt denselben Pfad. */
    const val PLAYBACK_TOGGLE_PATH = "/player/toggle"

    object PlayerStateKeys {
        const val STATUS = "status"
        const val WANTS_PLAYBACK = "wantsPlayback"
        const val TITLE = "title"
        const val ARTIST = "artist"
        const val HEADING_KIND = "headingKind"
        const val HEADING_VALUE = "headingValue"
        const val UPDATED_AT = "updatedAt"
    }

    object WishStateKeys {
        const val SUBMISSION_ID = "submissionId"
        const val WISH_STATE = "wishState"
        const val WISH_POSITION = "wishPosition"
        const val UPDATED_AT = "updatedAt"
    }

    /** Kodierung für „keine Warteschlangenposition“. */
    const val NO_WISH_POSITION = -1

    /** Typisierte Schreibschnittstelle, auf der Android-Seite eine DataMap. */
    interface Writer {
        fun putString(key: String, value: String)
        fun putBoolean(key: String, value: Boolean)
        fun putInt(key: String, value: Int)
        fun putLong(key: String, value: Long)
    }

    /** Typisierte Leseschnittstelle mit den Standardwerten der DataMap-Getter. */
    interface Reader {
        fun getString(key: String): String?
        /** Fehlende Werte gelten wie bei DataMap.getBoolean als false. */
        fun getBoolean(key: String): Boolean
        fun getInt(key: String, defaultValue: Int): Int
    }

    private val statusCodes = mapOf(
        PlayerDisplayStatus.VERBINDE to "VERBINDE",
        PlayerDisplayStatus.IN_VORBEREITUNG to "IN_VORBEREITUNG",
        PlayerDisplayStatus.SENDEPAUSE to "SENDEPAUSE",
        PlayerDisplayStatus.LIVE to "LIVE",
        PlayerDisplayStatus.VERBINDEN to "VERBINDEN",
        PlayerDisplayStatus.PRUEFT to "PRUEFT",
        PlayerDisplayStatus.STREAMFEHLER to "STREAMFEHLER",
        PlayerDisplayStatus.GETRENNT to "GETRENNT",
        PlayerDisplayStatus.STATUS_UNBEKANNT to "STATUS_UNBEKANNT",
        PlayerDisplayStatus.GESTOPPT to "GESTOPPT",
        PlayerDisplayStatus.BEREIT to "BEREIT",
    )

    private val headingCodes = mapOf(
        BroadcastHeadingKind.AUTODJ to "AUTODJ",
        BroadcastHeadingKind.LIVE to "LIVE",
        BroadcastHeadingKind.MODERATOR to "MODERATOR",
        BroadcastHeadingKind.TOPIC to "TOPIC",
        BroadcastHeadingKind.DEFAULT to "DEFAULT",
    )

    private val wishStateCodes = mapOf(
        WishState.PENDING to "PENDING",
        WishState.RECEIVED to "RECEIVED",
        WishState.QUEUED to "QUEUED",
        WishState.PREPARING to "PREPARING",
        WishState.PLAYING to "PLAYING",
        WishState.DONE to "DONE",
        WishState.DISCARDED to "DISCARDED",
    )

    fun encodeStatus(status: PlayerDisplayStatus): String = statusCodes.getValue(status)

    /** Unbekannte oder fehlende Werte bedeuten „Status unbekannt“. */
    fun decodeStatus(code: String?): PlayerDisplayStatus =
        statusCodes.entries.firstOrNull { it.value == code }?.key ?: PlayerDisplayStatus.STATUS_UNBEKANNT

    fun encodeHeadingKind(kind: BroadcastHeadingKind): String = headingCodes.getValue(kind)

    fun decodeHeadingKind(code: String?): BroadcastHeadingKind =
        headingCodes.entries.firstOrNull { it.value == code }?.key ?: BroadcastHeadingKind.DEFAULT

    fun encodeWishState(state: WishState): String = wishStateCodes.getValue(state)

    fun decodeWishState(code: String?): WishState? = wishStateCodes.entries.firstOrNull { it.value == code }?.key

    /** Vom Smartphone gespiegelter Playerzustand. */
    data class PlayerState(
        val status: PlayerDisplayStatus,
        val wantsPlayback: Boolean,
        val track: TrackMetadata?,
        val heading: BroadcastHeading,
    )

    fun writePlayerState(writer: Writer, state: PlayerState, updatedAtEpochMillis: Long) {
        writer.putString(PlayerStateKeys.STATUS, encodeStatus(state.status))
        writer.putBoolean(PlayerStateKeys.WANTS_PLAYBACK, state.wantsPlayback)
        writer.putString(PlayerStateKeys.TITLE, state.track?.title.orEmpty())
        writer.putString(PlayerStateKeys.ARTIST, state.track?.artist.orEmpty())
        writer.putString(PlayerStateKeys.HEADING_KIND, encodeHeadingKind(state.heading.kind))
        writer.putString(PlayerStateKeys.HEADING_VALUE, state.heading.value.orEmpty())
        writer.putLong(PlayerStateKeys.UPDATED_AT, updatedAtEpochMillis)
    }

    /** Ein leerer Titel bedeutet „kein Titel“; Überschriftswert und Interpret bleiben wie übertragen. */
    fun readPlayerState(reader: Reader): PlayerUiModel {
        val title = reader.getString(PlayerStateKeys.TITLE)?.takeIf(String::isNotEmpty)
        val artist = reader.getString(PlayerStateKeys.ARTIST)
        return PlayerUiModel(
            displayStatus = decodeStatus(reader.getString(PlayerStateKeys.STATUS)),
            wantsPlayback = reader.getBoolean(PlayerStateKeys.WANTS_PLAYBACK),
            broadcastHeading = BroadcastHeading(
                decodeHeadingKind(reader.getString(PlayerStateKeys.HEADING_KIND)),
                reader.getString(PlayerStateKeys.HEADING_VALUE),
            ),
            track = title?.let { TrackMetadata(it, artist.orEmpty()) },
        )
    }

    fun writeWishState(writer: Writer, submissionId: String, status: WishStatus, updatedAtEpochMillis: Long) {
        writer.putString(WishStateKeys.SUBMISSION_ID, submissionId)
        writer.putString(WishStateKeys.WISH_STATE, encodeWishState(status.state))
        writer.putInt(WishStateKeys.WISH_POSITION, status.position ?: NO_WISH_POSITION)
        writer.putLong(WishStateKeys.UPDATED_AT, updatedAtEpochMillis)
    }

    /** Die Uhr zeigt nur Zustand und positive Position; die Zustellfrist bleibt auf dem Smartphone. */
    fun readWishState(reader: Reader): WishStatus? = decodeWishState(reader.getString(WishStateKeys.WISH_STATE))?.let { state ->
        WishStatus(state, reader.getInt(WishStateKeys.WISH_POSITION, NO_WISH_POSITION).takeIf { it > 0 })
    }
}
