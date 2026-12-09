import {
    adminClient,
    hmacSha256Hex,
    jsonResponse,
    preflightResponse,
    safeEqual,
    vendorCredentials
} from '../_shared/razorpay.ts';

Deno.serve(async request => {
    if (request.method === 'OPTIONS') return preflightResponse();
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

    try {
        const rawBody = await request.text();
        const signature = request.headers.get('x-razorpay-signature') || '';
        if (!signature) return jsonResponse({ error: 'Missing Razorpay signature.' }, 400);

        const event = JSON.parse(rawBody);
        if (event.event !== 'payment.captured') return jsonResponse({ received: true });
        const payment = event.payload?.payment?.entity;
        const orderId = String(payment?.order_id || '');
        const paymentId = String(payment?.id || '');
        if (!orderId || !paymentId || payment.status !== 'captured') {
            return jsonResponse({ error: 'Razorpay capture details are invalid.' }, 400);
        }

        const client = adminClient();
        const { data: intent, error: intentError } = await client
            .from('razorpay_payment_intents')
            .select('id, vendor_id, amount_paise')
            .eq('razorpay_order_id', orderId)
            .maybeSingle();
        if (intentError) throw new Error('Unable to locate the matching bill payment.');
        if (!intent) return jsonResponse({ received: true, ignored: true });

        const credentials = await vendorCredentials(intent.vendor_id);
        const expectedSignature = await hmacSha256Hex(credentials.webhookSecret, rawBody);
        if (!safeEqual(expectedSignature, signature.toLowerCase())) {
            return jsonResponse({ error: 'Razorpay webhook signature could not be verified.' }, 400);
        }
        if (Number(payment.amount) !== Number(intent.amount_paise) || payment.currency !== 'INR') {
            return jsonResponse({ error: 'Captured amount does not match the bill total.' }, 409);
        }

        const { error: recordError } = await client.rpc('record_verified_razorpay_payment', {
            p_intent_id: intent.id,
            p_payment_id: paymentId
        });
        if (recordError) throw new Error('Verified payment could not be applied to the bills yet.');

        return jsonResponse({ received: true });
    } catch (error) {
        console.error('Razorpay webhook failed:', error instanceof Error ? error.message : 'Unknown error');
        return jsonResponse({
            error: error instanceof Error ? error.message : 'Razorpay webhook processing failed.'
        }, 400);
    }
});
