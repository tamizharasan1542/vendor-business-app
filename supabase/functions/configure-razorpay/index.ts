import {
    adminClient,
    authenticatedUser,
    encryptSecret,
    jsonResponse,
    preflightResponse
} from '../_shared/razorpay.ts';

Deno.serve(async request => {
    if (request.method === 'OPTIONS') return preflightResponse();
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

    try {
        const user = await authenticatedUser(request);
        const body = await request.json();
        const vendorId = String(body.vendorId || '');
        const keyId = String(body.keyId || '').trim();
        const keySecret = String(body.keySecret || '').trim();
        const webhookSecret = String(body.webhookSecret || '').trim();
        if (!vendorId || !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) || !keySecret || !webhookSecret) {
            return jsonResponse({ error: 'Enter a valid Razorpay Key ID, Key Secret and webhook secret.' }, 400);
        }

        const client = adminClient();
        const { data: membership, error: membershipError } = await client
            .from('business_members')
            .select('role')
            .eq('vendor_id', vendorId)
            .eq('user_id', user.id)
            .eq('role', 'owner')
            .maybeSingle();
        if (membershipError) throw new Error('Unable to verify business ownership.');
        if (!membership) return jsonResponse({ error: 'Only this business owner can configure payments.' }, 403);

        const { error } = await client.from('vendor_razorpay_credentials').upsert({
            vendor_id: vendorId,
            key_id: keyId,
            encrypted_key_secret: await encryptSecret(keySecret),
            encrypted_webhook_secret: await encryptSecret(webhookSecret),
            updated_at: new Date().toISOString()
        });
        if (error) throw new Error('Could not save Razorpay settings.');

        const { error: enableError } = await client
            .from('vendors')
            .update({ razorpay_enabled: true })
            .eq('id', vendorId);
        if (enableError) throw new Error('Settings were saved, but online payments could not be enabled.');

        const functionBase = `${Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '')}/functions/v1`;
        return jsonResponse({
            configured: true,
            webhookUrl: `${functionBase}/razorpay-webhook`
        });
    } catch (error) {
        console.error('Razorpay configuration failed:', error instanceof Error ? error.message : 'Unknown error');
        return jsonResponse({
            error: error instanceof Error ? error.message : 'Razorpay setup failed.'
        }, 400);
    }
});
