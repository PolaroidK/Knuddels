// Einstieg: Ereignisse anbinden und die Seite starten.
import { bootStrap } from './bootstrap.mjs';
import { bindCaseLookupLifecycle } from './case-lookup.mjs';
import { bindReminderHandlers } from './reminders.mjs';

bindReminderHandlers();
bindCaseLookupLifecycle();
bootStrap();
