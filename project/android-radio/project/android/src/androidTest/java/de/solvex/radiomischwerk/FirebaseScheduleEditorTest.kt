package de.solvex.radiomischwerk

import android.util.Base64
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.appcheck.*
import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.net.URL
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import java.net.ServerSocket
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/** Nur lokale Demo-Emulatoren. Keine echten Konten oder produktiven Sendeplanänderungen. */
class FirebaseScheduleEditorTest {
    @Test fun bothEditorsUseTheCommonJsonAndKeepTheAnonymousVisitorIdentity() = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("scheduleEditorEmulator") == "true")
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val options = FirebaseOptions.Builder().setProjectId("demo-radio-mischwerk-team")
            .setApplicationId("1:123456789:android:0000000000000000").setApiKey("AIzaSy" + "A".repeat(33)).build()
        val primary = FirebaseApp.initializeApp(context, options, "schedule-visitor-test")
        var editorApp = FirebaseApp.initializeApp(context, options, "schedule-editor-test")
        FirebaseAppCheck.getInstance(primary).installAppCheckProviderFactory {
            AppCheckProvider {
                val expiry = System.currentTimeMillis() + 3_600_000
                fun encode(value: String) = Base64.encodeToString(value.toByteArray(), Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
                val token = encode("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "." +
                    encode(JSONObject().put("sub", "android-editor-emulator").put("app_id", "android-editor-emulator")
                        .put("iat", System.currentTimeMillis() / 1000).put("exp", expiry / 1000).toString()) + "."
                Tasks.forResult(object : AppCheckToken() { override fun getToken() = token; override fun getExpireTimeMillis() = expiry })
            }
        }
        EditorAppCheckSetup.install(editorApp, primary)
        FirebaseAuth.getInstance(primary).useEmulator("10.0.2.2", 19109)
        FirebaseAuth.getInstance(primary).signInAnonymously().await()
        val visitor = FirebaseAuth.getInstance(primary).currentUser!!.uid
        var repo = FirebaseScheduleEditorRepository(context, editorApp, "europe-west3", "10.0.2.2", 19109, "10.0.2.2", 15101)
        val week = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY).toString()
        fun command() = UUID.randomUUID().toString().replace("-", "")
        try {
            try { repo.signIn("fremd@example.invalid", "Vorschau123!"); fail("Fremdes Konto wurde freigegeben") }
            catch (error: ScheduleEditorException) { assertEquals(EditorProblem.NOT_AUTHORIZED, error.problem) }
            for (email in listOf("admin@example.invalid", "sendeplan@example.invalid")) {
                repo.signIn(email, "Vorschau123!"); assertTrue(repo.session.value.allowed)
                val editorUid = FirebaseAuth.getInstance(editorApp).currentUser!!.uid
                repo = FirebaseScheduleEditorRepository(context, editorApp, "europe-west3", "10.0.2.2", 19109, "10.0.2.2", 15101, configureEmulators = false)
                assertEquals(editorUid, FirebaseAuth.getInstance(editorApp).currentUser!!.uid)
                repo.checkAccess(); assertTrue(repo.session.value.allowed)
                val old = repo.loadWeek(week)
                val entry = PublicScheduleEntry("", week, "12:00", "14:00", "live", "fixed", "Beispielmoderation", "Android-Testsendung")
                val request = ScheduleChange(command(), "save", week, old.revision!!, entry = entry)
                val saved = repo.submit(request)
                assertEquals(saved.revision, repo.submit(request).revision)
                val loaded = repo.loadWeek(week)
                val persisted = loaded.entries.single { it.topic == entry.topic && !it.isGeneratedScheduleGap() }
                assertEquals(saved.revision, loaded.revision)
                assertFalse(repo.hasPendingChange())
                val idToken = FirebaseAuth.getInstance(editorApp).currentUser!!.getIdToken(false).await().token!!
                for (method in listOf("GET", "PATCH", "DELETE")) {
                    val connection = URL("http://10.0.2.2:18109/v1/projects/demo-radio-mischwerk-team/databases/(default)/documents/publicSchedules/$week")
                        .openConnection() as java.net.HttpURLConnection
                    connection.requestMethod = method
                    connection.setRequestProperty("Authorization", "Bearer $idToken")
                    if (method == "PATCH") { connection.doOutput = true; connection.setRequestProperty("Content-Type", "application/json");
                        connection.outputStream.use { it.write("{\"fields\":{}}".toByteArray()) } }
                    assertEquals("Direkter Firestore-Zugriff muss auch für Redakteure gesperrt bleiben", 403, connection.responseCode)
                    connection.disconnect()
                }
                val http = URL("http://10.0.2.2:15101/demo-radio-mischwerk-team/europe-west3/getPublicScheduleHttp?week=$week")
                    .openConnection().apply { connectTimeout = 10000; readTimeout = 10000 }.getInputStream().bufferedReader().use { JSONObject(it.readText()) }
                assertEquals(loaded.revision, http.getInt("revision"))
                assertTrue(http.getJSONArray("entries").toString().contains("Android-Testsendung"))
                val changed = repo.submit(ScheduleChange(command(), "save", week, loaded.revision!!, persisted.id, persisted.copy(topic = "Android geändert")))
                try { repo.submit(ScheduleChange(command(), "save", week, loaded.revision!!, persisted.id, persisted)); fail("Veraltete Revision wurde akzeptiert") }
                catch (error: ScheduleEditorException) { assertEquals(EditorProblem.CONFLICT, error.problem) }
                repo.submit(ScheduleChange(command(), "delete", week, changed.revision, persisted.id))
                assertTrue(repo.loadWeek(week).entries.none { it.id == persisted.id })
                repo.signOut()
                assertEquals(visitor, FirebaseAuth.getInstance(primary).currentUser!!.uid)
                assertTrue(FirebaseAuth.getInstance(primary).currentUser!!.isAnonymous)
            }
            // Die Function speichert, aber ihre Antwort geht verloren. Auch die erste Statusabfrage fällt aus.
            val dropReply = AtomicBoolean(true)
            val server = ServerSocket(0, 8, java.net.InetAddress.getByName("127.0.0.1"))
            val proxy = thread(isDaemon = true, name = "schedule-fixture-proxy") {
                while (!server.isClosed) {
                    val socket = try { server.accept() } catch (_: Exception) { break }
                    thread(isDaemon = true) { socket.use { client ->
                        try {
                            client.soTimeout = 15000
                            val input = client.getInputStream()
                            fun line(): String {
                                val bytes = java.io.ByteArrayOutputStream()
                                while (true) { val value = input.read(); if (value < 0 || value == 10) break; if (value != 13) bytes.write(value); check(bytes.size() < 16000) }
                                return bytes.toString("UTF-8")
                            }
                            val path = line().split(' ')[1]
                            check(path.startsWith("/demo-radio-mischwerk-team/europe-west3/"))
                            val headers = mutableMapOf<String, String>()
                            while (true) { val header = line(); if (header.isEmpty()) break; val colon = header.indexOf(':'); if (colon > 0) headers[header.substring(0, colon).lowercase()] = header.substring(colon + 1).trim() }
                            val count = headers["content-length"]!!.toInt(); check(count in 0..32000)
                            val body = ByteArray(count); java.io.DataInputStream(input).readFully(body)
                            val suppressStatus = dropReply.get() && path.endsWith("/getScheduleChangeStatus")
                            val response: ByteArray
                            val status: Int
                            if (suppressStatus) { status = 503; response = "{\"error\":{\"status\":\"UNAVAILABLE\"}}".toByteArray() }
                            else {
                                val connection = URL("http://10.0.2.2:15101$path").openConnection() as java.net.HttpURLConnection
                                connection.requestMethod = "POST"; connection.doOutput = true; connection.connectTimeout = 10000; connection.readTimeout = 10000
                                for (name in listOf("authorization", "x-firebase-appcheck", "content-type")) headers[name]?.let { connection.setRequestProperty(name, it) }
                                connection.outputStream.use { it.write(body) }
                                val code = connection.responseCode
                                val bytes = (if (code < 400) connection.inputStream else connection.errorStream).use { it.readBytes() }
                                val suppress = dropReply.get() && path.endsWith("/submitScheduleChange") && code == 200
                                status = if (suppress) 503 else code
                                response = if (suppress) "{\"error\":{\"status\":\"UNAVAILABLE\"}}".toByteArray() else bytes
                                connection.disconnect()
                            }
                            client.getOutputStream().use { output ->
                                output.write("HTTP/1.1 $status Fixture\r\nContent-Type: application/json\r\nContent-Length: ${response.size}\r\nConnection: close\r\n\r\n".toByteArray()); output.write(response)
                            }
                        } catch (_: Exception) { /* Ein Abbruch bleibt ausschließlich im lokalen Fehlerfixture. */ }
                    } }
                }
            }
            var faultApp = FirebaseApp.initializeApp(context, options, "schedule-editor-fault-test")
            EditorAppCheckSetup.install(faultApp, primary)
            var faultRepo = FirebaseScheduleEditorRepository(context, faultApp, "europe-west3", "10.0.2.2", 19109, "127.0.0.1", server.localPort)
            try {
                faultRepo.signIn("sendeplan@example.invalid", "Vorschau123!")
                val old = faultRepo.loadWeek(week)
                val draft = PublicScheduleEntry("", week, "16:00", "18:00", "live", "fixed", "Beispielmoderation", "Antwortverlust")
                try { faultRepo.submit(ScheduleChange(command(), "save", week, old.revision!!, entry = draft)); fail("Fehlende Antwort darf kein bestätigter Erfolg sein") }
                catch (error: ScheduleEditorException) { assertEquals(EditorProblem.UNCERTAIN, error.problem) }
                assertTrue(faultRepo.hasPendingChange())
                faultRepo = FirebaseScheduleEditorRepository(context, faultApp, "europe-west3", "10.0.2.2", 19109, "127.0.0.1", server.localPort, configureEmulators = false)
                assertTrue(faultRepo.hasPendingChange())
                dropReply.set(false)
                val receipt = faultRepo.recover()!!
                assertEquals(old.revision!! + 1, receipt.revision)
                assertFalse(faultRepo.hasPendingChange())
                val plan = faultRepo.loadWeek(week)
                val restored = plan.entries.single { it.topic == "Antwortverlust" }
                faultRepo.submit(ScheduleChange(command(), "delete", week, plan.revision!!, restored.id))
                assertEquals(visitor, FirebaseAuth.getInstance(primary).currentUser!!.uid)
            } finally { faultRepo.signOut(); faultApp.delete(); server.close(); proxy.join(1000) }
        } finally { repo.signOut(); primary.delete(); editorApp.delete() }
    }

    /** Zweimal als getrennte Instrumentation aufrufen: Das SDK wird dadurch tatsächlich neu gestartet. */
    @Test fun editorLoginPersistsAcrossProcessRestart() = runBlocking {
        val phase = InstrumentationRegistry.getArguments().getString("editorRestartPhase")
        assumeTrue(phase == "prepare" || phase == "restore")
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.initializeApp(context, FirebaseOptions.Builder().setProjectId("demo-radio-mischwerk-team")
            .setApplicationId("1:123456789:android:0000000000000000").setApiKey("AIzaSy" + "A".repeat(33)).build(), "editor-restart-test")
        FirebaseAppCheck.getInstance(app).installAppCheckProviderFactory {
            AppCheckProvider {
                val expiry = System.currentTimeMillis() + 3_600_000
                fun encode(value: String) = Base64.encodeToString(value.toByteArray(), Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
                val token = encode("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "." + encode(JSONObject()
                    .put("sub", "editor-restart-test").put("app_id", "editor-restart-test")
                    .put("iat", System.currentTimeMillis() / 1000).put("exp", expiry / 1000).toString()) + "."
                Tasks.forResult(object : AppCheckToken() { override fun getToken() = token; override fun getExpireTimeMillis() = expiry })
            }
        }
        val repo = FirebaseScheduleEditorRepository(context, app, "europe-west3", "10.0.2.2", 19109, "10.0.2.2", 15101)
        if (phase == "prepare") repo.signIn("sendeplan@example.invalid", "Vorschau123!")
        else {
            assertTrue("SDK-Anmeldung muss den Prozessneustart überleben", repo.session.value.signedIn)
            repo.checkAccess(); assertTrue(repo.session.value.allowed); repo.signOut()
        }
        app.delete()
    }
}
