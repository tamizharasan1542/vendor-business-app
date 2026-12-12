// Supabase Auth "Send SMS" hook: sends the login OTP through the Renflair SMS
// API (https://sms.renflair.in/V1.php?API=...&PHONE=...&OTP=...) instead of
// Twilio/MessageBird/Vonage.
//
// Secrets (set with `supabase secrets set NAME=value`, never in the Vite .env):
//   SEND_SMS_HOOK_SECRET  the "v1,whsec_..." secret Supabase shows when you create the hook
//   RENFLAIR_API_KEY      your Renflair API key
//   SMS_PHONE_FORMAT      optional: "national" (default, 10-digit Indian number)
//                         or "international" (digits with country code, e.g. 919876543210)
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';

function fail(status: number, message: string) {
    return new Response(
        JSON.stringify({ error: { http_code: status, message } }),
        { status, headers: { 'Content-Type': 'application/json' } }
    );
}

Deno.serve(async request => {
    if (request.method !== 'POST') return fail(405, 'Method not allowed.');

    const hookSecret = Deno.env.get('SEND_SMS_HOOK_SECRET');
    const apiKey = Deno.env.get('RENFLAIR_API_KEY');
    if (!hookSecret || !apiKey) return fail(500, 'SMS hook is not configured.');

    // Only Supabase Auth may call this: verify the Standard Webhooks signature.
    const body = await request.text();
    let event: { user?: { phone?: string }; sms?: { otp?: string } };
    try {
        const verifier = new Webhook(hookSecret.replace('v1,whsec_', ''));
        event = verifier.verify(body, Object.fromEntries(request.headers));
    } catch {
        return fail(401, 'Invalid hook signature.');
    }

    let phone = String(event.user?.phone || '').replace(/\D/g, '');
    const otp = String(event.sms?.otp || '');
    if (!/^\d{8,15}$/.test(phone) || !/^\d{4,8}$/.test(otp)) {
        return fail(400, 'A valid phone number and OTP are required.');
    }
    if ((Deno.env.get('SMS_PHONE_FORMAT') || 'national') === 'national'
        && phone.length === 12 && phone.startsWith('91')) {
        phone = phone.slice(2);
    }

    // The API key travels in the query string, so this URL must never be logged.
    const url = new URL('https://sms.renflair.in/V1.php');
    url.searchParams.set('API', apiKey);
    url.searchParams.set('PHONE', phone);
    url.searchParams.set('OTP', otp);

    try {
        const response = await fetch(url);
        const text = await response.text();
        let result: Record<string, unknown> = {};
        try { result = JSON.parse(text); } catch { /* the provider may reply in plain text */ }

        // Renflair replies {"status":"SUCCESS","message":"SMS sent successfully."}.
        // Anything else is treated as a failure; only its message is logged.
        const failed = !response.ok || String(result.status ?? '').toUpperCase() !== 'SUCCESS';
        if (failed) {
            console.error('SMS provider rejected the message:', text.slice(0, 200));
            return fail(502, 'The SMS provider could not send the code.');
        }
    } catch (error) {
        console.error('SMS provider request failed:', error instanceof Error ? error.message : 'unknown error');
        return fail(502, 'The SMS provider could not be reached.');
    }

    return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
    });
});
