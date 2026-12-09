import {
    adminClient,
    authenticatedUser,
    jsonResponse,
    preflightResponse,
    razorpayRequest,
    vendorCredentials
} from '../_shared/razorpay.ts';

Deno.serve(async request => {
    if (request.method === 'OPTIONS') return preflightResponse();
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

    try {
        const user = await authenticatedUser(request);
        const body = await request.json();
        const vendorId = String(body.vendorId || '');
        const saleIds = [...new Set(
            Array.isArray(body.saleIds) ? body.saleIds.map(String) : []
        )];
        if (!vendorId || !saleIds.length || saleIds.length > 1000
            || saleIds.some(id => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
            return jsonResponse({ error: 'Choose one or more valid bills to pay.' }, 400);
        }

        const client = adminClient();
        const { data: vendor, error: vendorError } = await client
            .from('vendors')
            .select('razorpay_enabled')
            .eq('id', vendorId)
            .maybeSingle();
        if (vendorError) throw new Error('Unable to verify this business payment setup.');
        if (!vendor?.razorpay_enabled) {
            return jsonResponse({
                error: 'This business has not enabled online payments. Contact the business to arrange payment.'
            }, 409);
        }

        const { data: customers, error: customerError } = await client
            .from('customers')
            .select('id')
            .eq('vendor_id', vendorId)
            .eq('auth_user_id', user.id);
        if (customerError) throw new Error('Unable to verify this customer account.');
        const customerIds = (customers || []).map(customer => customer.id);
        if (!customerIds.length) return jsonResponse({ error: 'These bills are not linked to your account.' }, 403);

        const { data: sales, error: salesError } = await client
            .from('sales')
            .select('id, total_amount, paid_amount, payment_status')
            .eq('vendor_id', vendorId)
            .in('customer_id', customerIds)
            .in('id', saleIds);
        if (salesError) throw new Error('Unable to load the selected bills.');
        if (!sales || sales.length !== saleIds.length
            || sales.some(sale => sale.payment_status === 'paid')) {
            return jsonResponse({ error: 'One or more selected bills are no longer payable.' }, 409);
        }
        const dueAmount = sales.reduce(
            (total, sale) => total + Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount)),
            0
        );
        const amountPaise = Math.round(dueAmount * 100);
        if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
            return jsonResponse({ error: 'There is no outstanding amount to pay.' }, 400);
        }

        const credentials = await vendorCredentials(vendorId);
        const { data: intent, error: intentError } = await client
            .from('razorpay_payment_intents')
            .insert({
                vendor_id: vendorId,
                customer_ids: customerIds,
                sale_ids: saleIds,
                amount_paise: amountPaise
            })
            .select('id')
            .single();
        if (intentError || !intent) throw new Error('Unable to start a payment for these bills.');

        let razorpayOrder;
        try {
            razorpayOrder = await razorpayRequest(credentials, '/orders', {
                method: 'POST',
                body: JSON.stringify({
                    amount: amountPaise,
                    currency: 'INR',
                    receipt: `vendora_${intent.id}`
                })
            });
            if (!razorpayOrder?.id
                || Number(razorpayOrder.amount) !== amountPaise
                || razorpayOrder.currency !== 'INR') {
                throw new Error('Razorpay returned an order that did not match the bill total.');
            }
        } catch (error) {
            await client.from('razorpay_payment_intents')
                .update({ status: 'failed' })
                .eq('id', intent.id);
            throw error;
        }

        const { error: updateError } = await client
            .from('razorpay_payment_intents')
            .update({ razorpay_order_id: razorpayOrder.id })
            .eq('id', intent.id);
        if (updateError) {
            await client.from('razorpay_payment_intents')
                .update({ status: 'failed' })
                .eq('id', intent.id);
            throw new Error('Razorpay order was created but could not be linked to the bills.');
        }

        return jsonResponse({
            intentId: intent.id,
            keyId: credentials.keyId,
            orderId: razorpayOrder.id,
            amount: amountPaise,
            currency: 'INR'
        });
    } catch (error) {
        console.error('Razorpay order creation failed:', error instanceof Error ? error.message : 'Unknown error');
        return jsonResponse({
            error: error instanceof Error ? error.message : 'Could not start the payment.'
        }, 400);
    }
});
