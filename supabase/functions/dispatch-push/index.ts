import webpush from 'npm:web-push@3.6.7';
import { adminClient, jsonResponse } from '../_shared/razorpay.ts';

Deno.serve(async request => {
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

    try {
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        const authorization = request.headers.get('Authorization') || '';
        if (!serviceRoleKey || authorization !== `Bearer ${serviceRoleKey}`) {
            return jsonResponse({ error: 'Unauthorized.' }, 401);
        }

        const webhook = await request.json();
        const notification = webhook.record;
        if (
            webhook.type !== 'INSERT'
            || !notification?.recipient_user_id
            || !notification?.title
            || !notification?.body
        ) {
            return jsonResponse({ error: 'Expected a notification insert event.' }, 400);
        }

        const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
        const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
        const vapidSubject = Deno.env.get('VAPID_SUBJECT');
        if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
            throw new Error('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT must be configured.');
        }
        webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

        const client = adminClient();
        const { data: subscriptions, error } = await client
            .from('push_subscriptions')
            .select('id, endpoint, subscription')
            .eq('user_id', notification.recipient_user_id);
        if (error) throw new Error('Unable to load browser push subscriptions.');

        const message = JSON.stringify({
            title: notification.title,
            body: notification.body,
            url: '/'
        });
        const failures: string[] = [];
        await Promise.all((subscriptions || []).map(async subscription => {
            try {
                await webpush.sendNotification(subscription.subscription, message);
            } catch (error) {
                const statusCode = Number((error as { statusCode?: number })?.statusCode);
                if (statusCode === 404 || statusCode === 410) {
                    const { error: deleteError } = await client
                        .from('push_subscriptions')
                        .delete()
                        .eq('id', subscription.id);
                    if (deleteError) failures.push('expired subscription cleanup failed');
                } else {
                    console.error('Browser push delivery failed:', statusCode || 'unknown status');
                    failures.push('browser push delivery failed');
                }
            }
        }));

        if (failures.length) {
            return jsonResponse({ error: 'Some browser notifications could not be delivered.' }, 502);
        }
        return jsonResponse({ delivered: subscriptions?.length || 0 });
    } catch (error) {
        console.error('Push dispatch failed:', error instanceof Error ? error.message : 'Unknown error');
        return jsonResponse({
            error: error instanceof Error ? error.message : 'Push dispatch failed.'
        }, 500);
    }
});
