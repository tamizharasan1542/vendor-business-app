import {
    adminClient,
    authenticatedUser,
    hmacSha256Hex,
    jsonResponse,
    preflightResponse,
    razorpayRequest,
    safeEqual,
    vendorCredentials
} from '../_shared/razorpay.ts';

Deno.serve(async request => {
    if (request.method === 'OPTIONS') return preflightResponse();
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

    try {
        const user = await authenticatedUser(request);
        const body = await request.json();
        const intentId = String(body.intentId || '');
        const orderId = String(body.orderId || '');
        const paymentId = String(body.paymentId || '');
        const signature = String(body.signature || '');
        if (!intentId || !orderId || !paymentId || !signature) {
            return jsonResponse({ error: 'Razorpay payment details are incomplete.' }, 400);
        }

        const client = adminClient();
        const { data: intent, error: intentError } = await client
            .from('razorpay_payment_intents')
            .select('id, vendor_id, customer_ids, amount_paise, razorpay_order_id, status')
            .eq('id', intentId)
            .eq('razorpay_order_id', orderId)
            .maybeSingle();
        if (intentError) throw new Error('Unable to verify this payment.');
        if (!intent) return jsonResponse({ error: 'Payment order was not found.' }, 404);

        const { data: customers, error: customerError } = await client
            .from('customers')
            .select('id')
            .in('id', intent.customer_ids)
            .eq('vendor_id', intent.vendor_id)
            .eq('auth_user_id', user.id);
        if (customerError) throw new Error('Unable to verify this customer account.');
        if (!customers?.length) return jsonResponse({ error: 'This payment does not belong to your account.' }, 403);

        const credentials = await vendorCredentials(intent.vendor_id);
        const expectedSignature = await hmacSha256Hex(
            credentials.keySecret,
            `${orderId}|${paymentId}`
        );
        if (!safeEqual(expectedSignature, signature.toLowerCase())) {
            return jsonResponse({ error: 'Razorpay payment signature could not be verified.' }, 400);
        }

        const payment = await razorpayRequest(credentials, `/payments/${encodeURIComponent(paymentId)}`, {
            method: 'GET'
        });
        if (payment.order_id !== orderId
            || Number(payment.amount) !== Number(intent.amount_paise)
            || payment.currency !== 'INR') {
            return jsonResponse({ error: 'The payment does not match the selected bills.' }, 409);
        }
        if (payment.status !== 'captured') {
            return jsonResponse({
                pending: true,
                message: 'Payment is processing. The bill will update after Razorpay confirms it.'
            }, 202);
        }

        const { error: recordError } = await client.rpc('record_verified_razorpay_payment', {
            p_intent_id: intent.id,
            p_payment_id: paymentId
        });
        if (recordError) throw new Error('Payment was verified but bill status could not be updated yet.');

        return jsonResponse({ paid: true });
    } catch (error) {
        console.error('Razorpay payment verification failed:', error instanceof Error ? error.message : 'Unknown error');
        return jsonResponse({
            error: error instanceof Error ? error.message : 'Could not verify this payment.'
        }, 400);
    }
});
