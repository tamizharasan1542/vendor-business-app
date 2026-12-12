// Sends ONE real test SMS through the Renflair API, to check your API key and
// the phone format before wiring it into Supabase.
//
//   node scripts/test-sms.mjs +919876543210 [123456]
//
// Reads RENFLAIR_API_KEY (and optional SMS_PHONE_FORMAT) from supabase/functions/.env
// or from the environment. The key is never printed.
import fs from 'node:fs';

const envFile = new URL('../supabase/functions/.env', import.meta.url);
if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (match && !(match[1] in process.env)) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
}

const apiKey = process.env.RENFLAIR_API_KEY;
const [, , rawPhone, otp = String(Math.floor(100000 + Math.random() * 900000))] = process.argv;
if (!apiKey) {
    console.error('RENFLAIR_API_KEY is missing. Add it to supabase/functions/.env');
    process.exit(1);
}
if (!rawPhone) {
    console.error('Usage: node scripts/test-sms.mjs +919876543210 [otp]');
    process.exit(1);
}

let phone = rawPhone.replace(/\D/g, '');
if ((process.env.SMS_PHONE_FORMAT || 'national') === 'national' && phone.length === 12 && phone.startsWith('91')) {
    phone = phone.slice(2);
}

const url = new URL('https://sms.renflair.in/V1.php');
url.searchParams.set('API', apiKey);
url.searchParams.set('PHONE', phone);
url.searchParams.set('OTP', otp);

console.log(`Sending OTP ${otp} to ${phone} (format: ${process.env.SMS_PHONE_FORMAT || 'national'}) ...`);
const response = await fetch(url);
const text = await response.text();
console.log('HTTP status:', response.status);
console.log('Provider reply:', text.split(apiKey).join('[API key hidden]').slice(0, 500));
