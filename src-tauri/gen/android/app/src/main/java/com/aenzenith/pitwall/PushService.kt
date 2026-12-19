package com.aenzenith.pitwall

import org.unifiedpush.android.connector.FailedReason
import org.unifiedpush.android.connector.PushService as UnifiedPushService
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

/**
 * What the push service the user picked hands this phone (UnifiedPush). A message is the Mac's
 * wake: it carries nothing, and nothing of it is read.
 */
class PushService : UnifiedPushService() {
    override fun onNewEndpoint(endpoint: PushEndpoint, instance: String) = Wakes.endpoint(this, endpoint.url)

    override fun onMessage(message: PushMessage, instance: String) = Wakes.wake(this)

    override fun onRegistrationFailed(reason: FailedReason, instance: String) = Wakes.failed(this, reason.name)

    override fun onUnregistered(instance: String) = Wakes.endpoint(this, null)
}
