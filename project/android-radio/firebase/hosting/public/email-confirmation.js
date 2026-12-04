const form = document.getElementById("confirmation-login");
const account = document.getElementById("account");
const accountEmail = document.getElementById("account-email");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("login");
const checkButton = document.getElementById("check");
const resendButton = document.getElementById("resend");
const signoutButton = document.getElementById("signout");
const message = document.getElementById("message");
let client;
let busy = false;
let resendAfter = 0;
let resendTimer;

function tell(text, kind = "") {
  message.textContent = text;
  message.dataset.kind = kind;
}

function update() {
  const user = client?.user;
  form.hidden = Boolean(user);
  account.hidden = !user;
  accountEmail.textContent = user?.email || "";
  form.setAttribute("aria-busy", String(busy));
  account.setAttribute("aria-busy", String(busy));
  loginButton.disabled = busy || !client;
  emailInput.disabled = busy;
  passwordInput.disabled = busy;
  checkButton.disabled = busy;
  checkButton.hidden = user?.emailVerified === true;
  resendButton.hidden = user?.emailVerified === true;
  resendButton.disabled = busy || Date.now() < resendAfter;
  signoutButton.disabled = busy;
}

function failure(error) {
  const code = error?.code;
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) {
    return "E-Mail-Adresse oder Passwort stimmen nicht.";
  }
  if (code === "auth/too-many-requests") return "Zu viele Versuche. Bitte warte einige Minuten.";
  if (code === "auth/user-disabled") return "Dieses Konto ist deaktiviert.";
  if (code === "auth/network-request-failed") return "Keine Verbindung zu Firebase. Bitte versuche es erneut.";
  if (code === "auth/requires-recent-login" || code === "auth/user-token-expired" || code === "auth/invalid-user-token") {
    return "Bitte melde dich über „Anderes Konto“ erneut an.";
  }
  return "Das hat nicht geklappt. Bitte versuche es erneut.";
}

async function run(action) {
  if (busy || !client) return;
  busy = true;
  update();
  let focus;
  try { focus = await action(); }
  catch (error) { tell(failure(error), "error"); }
  finally { busy = false; update(); focus?.focus(); }
}

async function send() {
  tell("Bestätigungsmail wird angefordert …");
  await client.send();
  resendAfter = Date.now() + 60_000;
  clearTimeout(resendTimer);
  resendTimer = setTimeout(update, 60_000);
  tell("Mail gesendet. Öffne den Bestätigungslink in deinem Postfach. Prüfe auch den Spamordner.", "success");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy || !client || !form.reportValidity()) return;
  const email = emailInput.value.trim();
  let password = passwordInput.value;
  passwordInput.value = "";
  run(async () => {
    tell("Anmeldung wird geprüft …");
    try { await client.signIn(email, password); }
    finally { password = ""; }
    update();
    if (client.user.emailVerified) tell("Deine E-Mail-Adresse ist bereits bestätigt.", "success");
    else await send();
    return signoutButton;
  });
});

resendButton.addEventListener("click", () => {
  if (Date.now() < resendAfter) return;
  run(send);
});

checkButton.addEventListener("click", () => run(async () => {
  tell("Bestätigung wird geprüft …");
  await client.refresh();
  if (client.user.emailVerified) {
    tell("Deine E-Mail-Adresse ist bestätigt. Fertig!", "success");
    return signoutButton;
  } else tell("Noch nicht bestätigt. Öffne zuerst den Link in der Mail.");
}));

signoutButton.addEventListener("click", () => run(async () => {
  await client.signOut();
  clearTimeout(resendTimer);
  resendAfter = 0;
  form.reset();
  tell("");
  return emailInput;
}));

try {
  if (!["127.0.0.1", "localhost"].includes(location.hostname) || location.protocol !== "http:") {
    throw new Error("LOCAL_ONLY");
  }
  ({ client } = await import("./email-confirmation-client.js"));
  tell("");
} catch {
  tell("Die Anmeldung konnte nicht geladen werden. Öffne die Seite über die lokale Vorschau und lade sie erneut.", "error");
}
update();
