package de.solvex.radiomischwerk.model

/** Die Übermittlungsfrist gilt ausschließlich bis zur ersten Knuddels-Quittung. */
fun WishStatus.withDeliveryTimeout(nowEpochMillis: Long): WishStatus =
    if (state == WishState.PENDING && deliveryDeadlineEpochMillis?.let { it <= nowEpochMillis } == true) {
        WishStatus(WishState.DISCARDED)
    } else {
        this
    }
