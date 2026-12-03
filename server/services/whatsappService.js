const axios = require('axios');
require('dotenv').config();

/**
 * Service de notification WhatsApp Direct (API Meta Cloud officielle)
 */
function normalizePhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return null;
    if (digits.startsWith('257')) return digits;
    if (digits.length === 8) return `257${digits}`;
    return digits;
}

/**
 * Envoi WhatsApp à un numéro (Meta Cloud).
 * Tokens : WHATSAPP_* ou META_WA_*
 */
const sendWhatsAppTo = async (toPhone, message) => {
    try {
        const accessToken =
            process.env.WHATSAPP_ACCESS_TOKEN ||
            process.env.META_WA_ACCESS_TOKEN ||
            process.env.META_PAGE_ACCESS_TOKEN;
        const phoneId =
            process.env.WHATSAPP_PHONE_ID ||
            process.env.META_WA_PHONE_NUMBER_ID;
        const to = normalizePhone(toPhone);

        if (!accessToken || !phoneId || String(phoneId).includes('#')) {
            console.log('[WhatsApp_SKIP] Configuration Meta manquante (Token ou Phone ID).');
            console.log(`[WhatsApp_LOG] → ${to || '?'} : ${message}`);
            return false;
        }
        if (!to) {
            console.log('[WhatsApp_SKIP] Numéro destinataire invalide');
            return false;
        }

        console.log(`[WhatsApp_SEND] → ${to}`);

        const response = await axios.post(
            `https://graph.facebook.com/v18.0/${phoneId}/messages`,
            {
                messaging_product: 'whatsapp',
                to,
                type: 'text',
                text: { body: message },
            },
            {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
            }
        );

        if (response.data && response.data.messages) {
            console.log(`[WhatsApp_SUCCESS] ID: ${response.data.messages[0].id}`);
            return true;
        }
        console.error('[WhatsApp_ERROR] Réponse inattendue:', response.data);
        return false;
    } catch (err) {
        console.error(
            '[WhatsApp_CRITICAL_ERROR]',
            err.response ? err.response.data : err.message
        );
        return false;
    }
};

/** Compat : envoi admin (numéro par défaut) */
const sendWhatsApp = async (message) => {
    const recipientPhone = process.env.WHATSAPP_ADMIN_PHONE || '25779928864';
    return sendWhatsAppTo(recipientPhone, message);
};

module.exports = { sendWhatsApp, sendWhatsAppTo, normalizePhone };
