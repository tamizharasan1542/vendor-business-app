import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

export function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
}

export function preflightResponse() {
    return new Response('ok', { headers: corsHeaders });
}

function requiredEnv(name: string) {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`Missing Edge Function environment variable: ${name}`);
    return value;
}

export function adminClient() {
    return createClient(
        requiredEnv('SUPABASE_URL'),
        requiredEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { autoRefreshToken: false, persistSession: false } }
    );
}

export async function authenticatedUser(request: Request) {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) throw new Error('Sign in before continuing.');
    const client = createClient(requiredEnv('SUPABASE_URL'), requiredEnv('SUPABASE_ANON_KEY'));
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) throw new Error('Your session has expired. Sign in again.');
    return data.user;
}

function base64ToBytes(value: string) {
    return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function bytesToBase64(value: Uint8Array) {
    return btoa(String.fromCharCode(...value));
}

async function encryptionCryptoKey(usage: KeyUsage[]) {
    const key = base64ToBytes(requiredEnv('RAZORPAY_ENCRYPTION_KEY'));
    if (key.length !== 32) throw new Error('RAZORPAY_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
    return crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, usage);
}

export async function encryptSecret(value: string) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await encryptionCryptoKey(['encrypt']);
    const ciphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(value)
    );
    return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`;
}

export async function decryptSecret(value: string) {
    const [encodedIv, encodedCiphertext] = value.split('.');
    if (!encodedIv || !encodedCiphertext) throw new Error('Stored Razorpay credentials are invalid.');
    const key = await encryptionCryptoKey(['decrypt']);
    const plaintext = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(encodedIv) },
        key,
        base64ToBytes(encodedCiphertext)
    );
    return new TextDecoder().decode(plaintext);
}

export async function vendorCredentials(vendorId: string) {
    const client = adminClient();
    const { data, error } = await client
        .from('vendor_razorpay_credentials')
        .select('key_id, encrypted_key_secret, encrypted_webhook_secret')
        .eq('vendor_id', vendorId)
        .maybeSingle();
    if (error) throw new Error('Unable to load payment setup for this business.');
    if (!data) throw new Error('This business has not configured Razorpay yet.');
    return {
        keyId: data.key_id as string,
        keySecret: await decryptSecret(data.encrypted_key_secret as string),
        webhookSecret: await decryptSecret(data.encrypted_webhook_secret as string)
    };
}

export async function razorpayRequest(
    credentials: { keyId: string; keySecret: string },
    path: string,
    init: RequestInit = {}
) {
    const basicAuth = btoa(`${credentials.keyId}:${credentials.keySecret}`);
    const response = await fetch(`https://api.razorpay.com/v1${path}`, {
        ...init,
        headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
            ...init.headers
        }
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
        console.error('Razorpay API request failed:', response.status);
        throw new Error('Razorpay could not process this request. Check the vendor payment settings.');
    }
    return result;
}

export async function hmacSha256Hex(secret: string, value: string) {
    const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function safeEqual(first: string, second: string) {
    if (first.length !== second.length) return false;
    let difference = 0;
    for (let index = 0; index < first.length; index += 1) {
        difference |= first.charCodeAt(index) ^ second.charCodeAt(index);
    }
    return difference === 0;
}
