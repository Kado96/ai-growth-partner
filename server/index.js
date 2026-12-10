const express = require('express');
const cors = require('cors');
const axios = require('axios');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

// Preserve host environment PORT (e.g. Render)
const HOST_PORT = process.env.PORT;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Load local .env files if present (fallback for local dev)
const envLocalPath = path.join(__dirname, '.env');
const envProdPath = path.join(__dirname, '..', '.env.production');

if (fs.existsSync(envLocalPath)) {
    require('dotenv').config({ path: envLocalPath });
}
if (fs.existsSync(envProdPath)) {
    require('dotenv').config({ path: envProdPath });
}

// Ensure host PORT takes precedence
if (HOST_PORT) {
    process.env.PORT = HOST_PORT;
}

console.log(`[INIT] Environment: ${NODE_ENV}`);

const ASSISTANT_NAME = 'Alexa';
const app = express();

// -- Security Headers & CSP --
app.use((req, res, next) => {
    if (NODE_ENV === 'production') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        res.setHeader(
            'Content-Security-Policy',
            [
                "default-src 'self'",
                "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://tracker.metricool.com",
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
                "font-src 'self' https://fonts.gstatic.com data:",
                "img-src 'self' data: blob: https:",
                "media-src 'self' blob: https:",
                "frame-src https://www.youtube.com https://youtube.com",
                "connect-src 'self' https: wss:",
                "object-src 'none'",
                "base-uri 'self'",
                "form-action 'self'",
                "frame-ancestors *"
            ].join('; ')
        );
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'ALLOWALL');
    next();
});

// -- Database & Media config --
const sequelize = require('./config/database');
require('./models/ContactMessage');
require('./models/Media');
require('./models/hiremeAssociations');
const Visitor = require('./models/Visitor');
const mediaRoutes = require('./routes/mediaRoutes');
const hiremeRoutes = require('./routes/hiremeRoutes');
const { mountHireMeMonetization } = require('./services/monetizationMount');
const { startJobRefreshScheduler } = require('./services/jobRefreshScheduler');

// Synchronisation DB au démarrage (alter: true en local pour nouvelles tables HireMe)
const syncAlter = process.env.NODE_ENV !== 'production' || process.env.HIREME_SYNC_ALTER === '1';
sequelize.sync({ alter: syncAlter }).then(async () => {
    console.log(`[INIT] Base de données Sequelize synchronisée (alter=${syncAlter}).`);
    try {
        const { JobOffer, JobSource } = require('./models/hiremeAssociations');
        const sourceCount = await JobSource.count();
        if (sourceCount === 0) {
            await JobSource.bulkCreate([
                { name: 'ReliefWeb', url: 'https://reliefweb.int/jobs', type: 'api', collectMethod: 'scheduler', isActive: true },
                { name: 'Impactpool', url: 'https://www.impactpool.org', type: 'api', collectMethod: 'n8n', isActive: false },
                { name: 'UN Careers', url: 'https://careers.un.org', type: 'api', collectMethod: 'n8n', isActive: false },
                { name: 'Démo', url: null, type: 'manual', collectMethod: 'seed', isActive: true },
            ]);
            console.log('[INIT] Sources Opportunités seedées.');
        }
        const offerCount = await JobOffer.count({ where: { isActive: true } });
        if (offerCount === 0) {
            const { runJobCollection } = require('./services/jobCollectService');
            const summary = await runJobCollection();
            console.log('[INIT] Première collecte Opportunités:', summary.offerCount, 'offres');
        }
    } catch (seedErr) {
        console.warn('[INIT] Seed Opportunités:', seedErr.message);
    }
}).catch(err => {
    console.error("[CRITICAL] Erreur de synchronisation DB:", err);
});

const PORT = process.env.PORT || 5001;

// Configuration CORS (Render + Netlify + InfinityFree/Wuaze + Dev local)
const allowedOrigins = [
    'https://ai-growth-partner.onrender.com',
    'https://koraagency.wuaze.com',
    'http://koraagency.wuaze.com',
    'https://koragency.netlify.app',
    'http://localhost:8080',
    'http://localhost:8081',
    'http://localhost:5173',
    'http://localhost:3000',
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, true); // Permissif pour éviter blocages prod
    },
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // AfriPay webhook

// HireMe — opportunités Burundi + auth candidats
app.use('/api/hireme', hiremeRoutes);
try {
    mountHireMeMonetization(app);
} catch (err) {
    console.error('[INIT] Monetization mount failed:', err.message);
}

// Middleware de comptage des visiteurs (Filtrage des assets statiques & bot)
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.url.startsWith('/api') && !req.url.match(/\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2)$/)) {
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
        Visitor.create({
            ip: Array.isArray(ip) ? ip[0] : ip.split(',')[0].trim(),
            userAgent: req.headers['user-agent'] || '',
            path: req.url
        }).catch(err => console.error('[VISITOR_LOG_ERR]', err.message));
    }
    next();
});

// Logger de diagnostic
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
});

let supabase = null;
try {
    supabase = require('./supabaseClient');
    console.log("[INIT] Supabase client checked.");
} catch (e) {
    console.error("[CRITICAL] Failed to load Supabase client:", e.message);
}

const CONFIG_FILE = path.join(__dirname, 'config.json');
const TRANSACTIONS_FILE = path.join(__dirname, 'transactions.json');

const DEFAULT_CONFIG = {
    branding: { name: "Kora Agency", description: "votre partenaire de croissance digitale.", motto: "L'excellence par l'automatisation." },
    services: { items: [] },
    about: { methodology: [] }
};

const ensureArray = (value, fallback = []) => (Array.isArray(value) ? value : fallback);

const normalizeServiceItems = (items) =>
    ensureArray(items).map((item) => {
        if (!item || typeof item !== 'object') return item;
        return { ...item, questions: ensureArray(item.questions) };
    });

const normalizeConfig = (config) => {
    if (!config || typeof config !== 'object') return config;

    const rawServices = config.services;
    const services = Array.isArray(rawServices)
        ? { items: normalizeServiceItems(rawServices) }
        : rawServices && typeof rawServices === 'object'
            ? rawServices
            : {};

    const about = config.about && typeof config.about === 'object' ? config.about : {};
    const hero = config.hero && typeof config.hero === 'object' ? config.hero : {};
    const footer = config.footer && typeof config.footer === 'object' ? config.footer : {};

    const news = ensureArray(config.news).map((n) =>
        typeof n === 'string' ? n : (n && typeof n === 'object' && 'text' in n ? String(n.text) : String(n ?? ''))
    );

    return {
        ...config,
        news,
        services: { ...services, items: normalizeServiceItems(services.items) },
        about: { ...about, methodology: ensureArray(about.methodology) },
        hero: {
            ...hero,
            stats: ensureArray(hero.stats),
            title: typeof hero.title === 'string' ? hero.title : String(hero.title ?? ''),
        },
        footer: { ...footer, links: ensureArray(footer.links) },
    };
};

const Content = require('./models/Content');
const Blog = require('./models/Blog');
const Setting = require('./models/Setting');
const Knowledge = require('./models/Knowledge');
const Media = require('./models/Media');

const getConfig = async () => {
    let config = { ...DEFAULT_CONFIG, news: [] };

    // Source de vérité locale : config.json (évite les locks SQLite / config admin obsolète)
    try {
        if (fs.existsSync(CONFIG_FILE)) {
            const localData = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
            console.log('[CONFIG] Chargée depuis config.json');
            return normalizeConfig({ ...config, ...localData });
        }
    } catch (e) {
        console.error("[CONFIG] Erreur lecture config.json:", e.message);
    }

    // Fallback BDD uniquement si le fichier est absent
    try {
        const contents = await Content.findAll();
        if (contents.length > 0) {
            for (const item of contents) {
                if (item.section === 'general') {
                    config[item.name] = item.metadata;
                } else if (item.section === 'news') {
                    config.news.push(item.metadata);
                }
            }
            console.log('[CONFIG] Chargée depuis la BDD');
            return normalizeConfig(config);
        }
    } catch (e) {
        console.error("[CONFIG] Erreur BDD:", e.message);
    }

    return normalizeConfig(config);
};

const saveConfig = async (updatedConfig) => {
    try {
        for (const [key, value] of Object.entries(updatedConfig)) {
            if (Array.isArray(value)) {
                // e.g. news
                await Content.destroy({ where: { section: key } });
                for (let i = 0; i < value.length; i++) {
                    await Content.create({ section: key, name: `${key}_${i}`, metadata: value[i] });
                }
            } else {
                // e.g. branding, hero, services, about, footer
                const existing = await Content.findOne({ where: { section: 'general', name: key } });
                if (existing) {
                    await existing.update({ metadata: value });
                } else {
                    await Content.create({ section: 'general', name: key, metadata: value });
                }
            }
        }
        // Backup local JSON
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(updatedConfig, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error("Error saving DB config", e);
        return false;
    }
};

const getTransactions = async () => {
    if (supabase) {
        const { data, error } = await supabase
            .from('transactions')
            .select('*')
            .order('date', { ascending: false });
        if (!error) return data;
    }
    // Fallback JSON
    try {
        if (fs.existsSync(TRANSACTIONS_FILE)) {
            return JSON.parse(fs.readFileSync(TRANSACTIONS_FILE, 'utf8'));
        }
    } catch (e) { console.error("Error reading local transactions", e); }
    return [];
};

const upsertTransaction = async (txn) => {
    if (supabase) {
        const { error } = await supabase
            .from('transactions')
            .upsert(txn);
        if (!error) return true;
    }
    // Fallback JSON
    try {
        let transactions = [];
        if (fs.existsSync(TRANSACTIONS_FILE)) {
            transactions = JSON.parse(fs.readFileSync(TRANSACTIONS_FILE, 'utf8'));
        }
        const idx = transactions.findIndex(t => t.id === txn.id);
        if (idx >= 0) transactions[idx] = { ...transactions[idx], ...txn };
        else transactions.unshift(txn);
        fs.writeFileSync(TRANSACTIONS_FILE, JSON.stringify(transactions, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error("Error saving local transaction", e);
        return false;
    }
};

// Logger simple
app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
    next();
});

// Health: utiliser /api/health (déjà défini plus bas).
// Ne pas répondre sur `/` ici — ça bloquerait le SPA servi depuis client/dist en prod.

// --- Media Routes & Static Server ---
app.use('/api/media', mediaRoutes);

// Servir les médias locaux
const mediaPath = path.join(__dirname, 'media');
if (fs.existsSync(mediaPath)) {
    app.use('/media', express.static(mediaPath));
}

// --- Administration Routes ---
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    const adminUser = process.env.ADMIN_USER || 'donald';
    const adminPass = process.env.ADMIN_PASS || 'donald';
    if (username === adminUser && password === adminPass) {
        res.json({ success: true, token: 'admin_token_secure_xyz789' });
    } else {
        res.status(401).json({ success: false, message: 'Identifiants incorrects' });
    }
});

const requireAdmin = (req, res, next) => {
    const token = req.headers['authorization'];
    if (token === 'Bearer admin_token_secure_xyz789') next();
    else res.status(401).json({ success: false, message: 'Non autorisé' });
};

// --- Config Routes ---
app.get('/api/config', async (req, res) => {
    try {
        const config = await getConfig();
        if (!config) return res.json(normalizeConfig(DEFAULT_CONFIG));
        return res.json(config);
    } catch (e) {
        console.error('[CONFIG] GET /api/config failed:', e);
        // Fallback d'urgence : ne jamais envoyer une 500 pour bloquer le frontend
        return res.json(normalizeConfig(DEFAULT_CONFIG));
    }
});

app.post('/api/config', requireAdmin, async (req, res) => {
    if (await saveConfig(req.body)) {
        res.json({ success: true, message: 'Configuration enregistrée' });
    } else {
        res.status(500).json({ success: false, message: 'Erreur lors de la sauvegarde' });
    }
});

// --- Transactions Routes ---
app.get('/api/transactions', requireAdmin, async (req, res) => {
    const transactions = await getTransactions();
    res.json(transactions);
});

app.post('/api/callback', async (req, res) => {
    const { status, amount, currency, transaction_ref, payment_method, client_token, phone, payer_phone, phone_number } = req.body;
    console.log(`[CALLBACK] Transaction ${client_token} : ${status}`);

    const txnUpdate = {
        id: client_token,
        status: status === 'success' ? 'success' : 'failed',
        transaction_ref,
        payment_method,
        phone: phone || payer_phone || phone_number,
        last_callback: new Date().toISOString()
    };

    await upsertTransaction(txnUpdate);

    // Email logic remains similar, but using the new getConfig
    if (status === 'success') {
        const transactions = await getTransactions();
        const fullTxn = transactions.find(t => t.id === client_token);
        if (fullTxn && fullTxn.email) {
            sendPaymentEmail(fullTxn.email, client_token, 'success');
        }
    }
    res.status(200).send('OK');
});

app.post('/api/transactions', async (req, res) => {
    await upsertTransaction(req.body);
    res.json({ success: true });
});

app.get('/api/check-status/:transactionId', async (req, res) => {
    const { transactionId } = req.params;

    const transactions = await getTransactions();
    const localTxn = transactions.find(t => t.id === transactionId);

    if (localTxn) {
        const statusMap = {
            'success': 'SUCCESS',
            'completed': 'SUCCESS',
            'failed': 'FAILED',
            'pending': 'PENDING'
        };
        return res.json({
            status: statusMap[localTxn.status] || localTxn.status.toUpperCase(),
            transaction: localTxn
        });
    }

    res.json({ status: 'PENDING', message: 'Transaction not found yet' });
});

// --- System mailer ---
const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false, // Use STARTTLS
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

const sendPaymentEmail = async (email, transactionId, status) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log("Email credentials not configured.");
        return { success: false, message: "Email credentials missing" };
    }

    const isSuccess = status === 'success' || status === 'completed' || status === 'SUCCESS';
    const config = await getConfig() || { downloadUrl: "https://drive.google.com/file/d/1jk5kbmm74K6nf9OYcs03aJ0Zd1-GCY74/view?usp=drive_link" };
    const downloadUrl = config.downloadUrl;

    const mailOptions = {
        from: `"Kora Agency Support" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: isSuccess
            ? `✅ Succès : Votre commande Kora Agency est prête ! (${transactionId})`
            : `⚠️ Problème : État de votre paiement Kora Agency (${transactionId})`,
        html: isSuccess ? `
            <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 10px; padding: 20px;">
                <h2 style="color: #00a884; text-align: center;">Félicitations !</h2>
                <p>Bonjour,</p>
                <p>Nous avons le plaisir de vous informer que votre paiement pour <b>votre service Kora Agency</b> a été validé avec succès.</p>
                <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; border-left: 5px solid #00a884; margin: 20px 0;">
                    <p style="margin: 0;"><b>ID Transaction :</b> ${transactionId}</p>
                    <p style="margin: 5px 0 0 0;"><b>Produit :</b> Service Premium Digital Growth</p>
                </div>
                <p>Vous pouvez télécharger votre logiciel en cliquant sur le bouton ci-dessous :</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${downloadUrl}" style="background-color: #0d6efd; color: white; padding: 15px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">ACCÉDER AU SERVICE</a>
                </div>
                <p style="font-size: 12px; color: #666;">Si le bouton ne fonctionne pas, copiez ce lien : ${downloadUrl}</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 11px; color: #999; text-align: center;">Merci d'avoir choisi Kora Agency - Votre partenaire de croissance digitale.</p>
            </div>
        ` : `
            <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #f44336; border-radius: 10px; padding: 20px;">
                <h2 style="color: #f44336; text-align: center;">Attention : Paiement non complété</h2>
                <p>Bonjour,</p>
                <p>Nous avons bien reçu votre signalement pour la transaction <b>${transactionId}</b>, mais le paiement n'est pas encore confirmé.</p>
                <p><b>Statut actuel :</b> ${status}</p>
                <div style="background-color: #fffde7; padding: 15px; border-radius: 5px; border-left: 5px solid #fbc02d; margin: 20px 0;">
                    <p style="margin: 0;"><b>Conseils :</b></p>
                    <ul style="margin: 10px 0 0 0;">
                        <li>Vérifiez que votre solde Lumicash/Ecocash est suffisant.</li>
                        <li>Assurez-vous d'avoir validé la transaction sur votre téléphone.</li>
                        <li>Réessayez de cliquer sur "Acheter Maintenant" sur le site.</li>
                    </ul>
                </div>
                <p>Si vous avez été débité, n'ayez crainte. Notre support vérifie manuellement les transactions toutes les heures.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 11px; color: #999; text-align: center;">Support Technique - Kora Agency</p>
            </div>
        `
    };

    try {
        await transporter.sendMail(mailOptions);

        // NOTIFICATION ADMIN SYSTÉMATIQUE
        await transporter.sendMail({
            from: `"Kora Sales Bot" <${process.env.EMAIL_USER}>`,
            to: "kandekedonald@gmail.com",
            subject: `[PAIEMENT] ${isSuccess ? 'SUCCÈS' : 'ÉCHEC'} - ${transactionId}`,
            html: `<h3>Détails de la transaction</h3>
                   <p><strong>ID :</strong> ${transactionId}</p>
                   <p><strong>Client :</strong> ${email}</p>
                   <p><strong>Statut :</strong> ${status}</p>
                   <hr/>
                   <p>Ceci est un rapport automatique de Kora Agency.</p>`
        });

        // NOTIFICATION WHATSAPP DIRECTE
        const { sendWhatsApp } = require('./services/whatsappService');
        await sendWhatsApp(`💰 PAIEMENT ${isSuccess ? 'REÇU' : 'ÉCHOUÉ'} : ${transactionId} de ${email} (${status})`);

        return { success: true };
    } catch (error) {
        console.error("Error sending email:", error);
        return { success: false, error: error.message };
    }
};

app.post('/api/notify-payment', async (req, res) => {
    const { email, transactionId, status } = req.body;
    const result = await sendPaymentEmail(email, transactionId, status);
    if (result.success) {
        res.json({ success: true, message: 'Email envoyé avec succès' });
    } else {
        res.status(500).json(result);
    }
});

const ContactMessage = require('./models/ContactMessage');

// --- Email Notifier (For Quotes & Contacts) ---
const sendAdminNotification = async (type, data) => {
    let subject = "";
    let html = "";

    // 0) Sauvegarder en base de données pour l'interface Admin
    try {
        await ContactMessage.create({
            type: type,
            name: data.name || 'Visiteur',
            email: data.email || null,
            whatsapp: data.whatsapp || null,
            service: data.service || null,
            message: data.message || null,
            answers: data.answers || null,
        });
        console.log(`[DB] Message client sauvegardé (${type})`);
    } catch (dbErr) {
        console.error('[DB_ERROR] Échec sauvegarde message:', dbErr.message);
    }

    if (type === 'quote') {
        subject = `[NOUVEAU DEVIS] ${data.service} - ${data.name}`;
        html = `
            <div style="font-family: sans-serif; max-width: 600px; border: 1px solid #eee; padding: 20px;">
                <h2 style="color: #2F2F2F;">Demande de Devis - ${data.service}</h2>
                <hr/>
                <p><strong>Client :</strong> ${data.name}</p>
                <p><strong>WhatsApp :</strong> <a href="https://wa.me/${data.whatsapp ? data.whatsapp.replace(/\D/g, '') : ''}">${data.whatsapp || 'Non fourni'}</a></p>
                <hr/>
                <h3>Réponses au Questionnaire :</h3>
                <ul>
                    ${Object.entries(data.answers || {}).map(([q, a]) => `<li><strong>${q} :</strong> ${a}</li>`).join('')}
                </ul>
                <hr/>
                <p style="font-size: 12px; color: #666;">Envoyé par le système Kora Agency</p>
            </div>
        `;
    } else {
        subject = `[CONTACT] Nouveau message de ${data.name}`;
        html = `
            <div style="font-family: sans-serif; max-width: 600px; border: 1px solid #eee; padding: 20px;">
                <h2 style="color: #2F2F2F;">Nouveau Message de Contact</h2>
                <hr/>
                <p><strong>Nom :</strong> ${data.name}</p>
                <p><strong>Email :</strong> ${data.email}</p>
                <p><strong>WhatsApp :</strong> ${data.whatsapp || 'Non fourni'}</p>
                <hr/>
                <h3>Message :</h3>
                <p>${data.message}</p>
                <hr/>
                <p style="font-size: 12px; color: #666;">Envoyé via le formulaire de contact Kora Agency</p>
            </div>
        `;
    }

    // 1) Lancement asynchrone de la notification admin par e-mail
    transporter.sendMail({
        from: `"Kora Notifications" <${process.env.EMAIL_USER}>`,
        to: "kandekedonald@gmail.com",
        replyTo: data.email || undefined,
        subject: subject,
        html: html,
    }).then(() => console.log(`[MAIL] Notification admin envoyée pour : ${type}`))
      .catch(err => console.error('[MAIL] Erreur envoi notification admin :', err.message));

    // 2) Notification n8n
    const { sendToN8N } = require('./services/n8nService');
    sendToN8N(type === 'quote' ? 'new_quote' : 'new_contact', data)
        .catch(err => console.error('[N8N_ERR]', err.message));

    // 3) Notification WhatsApp
    const { sendWhatsApp } = require('./services/whatsappService');
    const waMsg = type === 'quote'
        ? `🚀 NOUVEAU DEVIS : ${data.name} pour ${data.service} (${data.whatsapp})`
        : `📧 NOUVEAU CONTACT : ${data.name} (${data.email})`;
    sendWhatsApp(waMsg).catch(err => console.error('[WA_ERR]', err.message));

    // 4) Auto-réponse IA client par e-mail (si email fourni)
    if (data.email) {
        sendClientAutoReply(type, data).catch(err => console.error('[AUTO_REPLY_ERR]', err.message));
    }

    return true;
};

const sendClientAutoReply = async (type, data) => {
    try {
        const config = await getConfig();
        const userPrompt = type === 'quote'
            ? `Demande de devis pour le service "${data.service}". Précisions du client : ${JSON.stringify(data.answers || {})}`
            : `Message de contact : "${data.message}"`;

        const { context, matchedServices } = await getLocalContext(userPrompt, config);
        const alexaPrompt = buildAlexaPrompt(config, context, matchedServices, []);

        let aiReply = null;
        const confirmPrompt = `Le client ${data.name} vous a envoyé une demande (${type}). Rédigez une réponse professionnelle et personnalisée de confirmation en son nom.`;

        // 1) Tentative OpenRouter (prioritaire)
        if (process.env.OPENROUTER_API_KEY) {
            try {
                aiReply = await generateWithOpenRouter(alexaPrompt, confirmPrompt);
            } catch (orErr) {
                console.warn('[AUTO_REPLY_OPENROUTER_FAIL]', orErr.message);
            }
        }

        // 2) Fallback Gemini si OpenRouter échoue ou non configuré
        if (!aiReply && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'votre_cle_gemini_ici') {
            try {
                aiReply = await generateWithGemini(alexaPrompt, confirmPrompt);
            } catch (gemErr) {
                console.warn('[AUTO_REPLY_GEMINI_FAIL]', gemErr.message);
            }
        }

        // 3) Fallback alexaBrain (BM25 local)
        if (!aiReply) {
            aiReply = alexaBrain.query(userPrompt).reply;
        }

        const emailHtml = `
            <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 10px; padding: 25px; color: #333;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <h2 style="color: #6366f1; margin: 0;">${config.branding?.name || 'Kora Agency'}</h2>
                    <p style="font-size: 13px; color: #666; margin-top: 5px;">${config.branding?.description || 'Votre partenaire de croissance digitale'}</p>
                </div>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
                <p>Bonjour <strong>${data.name}</strong>,</p>
                <p>Nous avons bien reçu votre ${type === 'quote' ? 'demande de devis' : 'message'} et nous vous en remercions chaleureusement.</p>
                
                <div style="background-color: #f8fafc; border-left: 4px solid #6366f1; padding: 15px; border-radius: 4px; margin: 20px 0; font-size: 14px; line-height: 1.6;">
                    ${aiReply.replace(/\n/g, '<br/>')}
                </div>

                <p>Un membre de notre équipe prendra directement contact avec vous rapidement si des précisions sont nécessaires.</p>
                <p>Vous pouvez également nous joindre directement via WhatsApp au <strong>+257 79 92 88 64</strong>.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 25px 0 15px 0;" />
                <p style="font-size: 11px; color: #999; text-align: center;">${config.branding?.name || 'Kora Agency'} — ${config.branding?.motto || 'L\'excellence par l\'automatisation'}</p>
            </div>
        `;

        await transporter.sendMail({
            from: `"${config.branding?.name || 'Kora Agency'}" <${process.env.EMAIL_USER}>`,
            to: data.email,
            subject: `[Kora Agency] Confirmation de votre ${type === 'quote' ? 'demande de devis' : 'message'}`,
            html: emailHtml,
        });

        console.log(`[AUTO_REPLY] Email d'auto-réponse IA envoyé avec succès à ${data.email}`);
    } catch (err) {
        console.error('[AUTO_REPLY_ERROR] Échec envoi auto-réponse client :', err);
    }
};

app.post('/api/quote', async (req, res) => {
    try {
        const success = await sendAdminNotification('quote', req.body);
        if (success) {
            res.json({ success: true, message: "Devis transmis par email avec succès." });
        } else {
            res.status(500).json({ success: false, message: "Erreur lors de l'envoi de l'email." });
        }
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/contact-message', async (req, res) => {
    try {
        const success = await sendAdminNotification('contact', req.body);
        if (success) {
            res.json({ success: true, message: "Message transmis avec succès." });
        } else {
            res.status(500).json({ success: false, message: "Erreur lors de l'envoi de l'email." });
        }
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// --- ROUTES GESTION MESSAGES CLIENTS & STATISTIQUES (ADMIN) ---
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
    try {
        const totalVisits = await Visitor.count();
        const uniqueVisitors = await Visitor.count({
            distinct: true,
            col: 'ip'
        });
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        
        const { Op } = require('sequelize');
        const todayVisits = await Visitor.count({
            where: {
                createdAt: {
                    [Op.gte]: todayStart
                }
            }
        });

        // Récupérer les 50 dernières visites détaillées
        const recentVisitors = await Visitor.findAll({
            order: [['createdAt', 'DESC']],
            limit: 50
        });

        res.json({
            totalVisits,
            uniqueVisitors,
            todayVisits,
            recentVisitors
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Endpoint Export Excel (CSV)
app.get('/api/admin/visitors/export', requireAdmin, async (req, res) => {
    try {
        const visitors = await Visitor.findAll({
            order: [['createdAt', 'DESC']],
            limit: 1000
        });

        let csv = 'ID;Date & Heure;IP Visiteur;Page Consulte;Navigateur (User Agent)\n';
        visitors.forEach(v => {
            const dateStr = new Date(v.createdAt).toLocaleString('fr-FR');
            const cleanPath = (v.path || '/').replace(/;/g, ',');
            const cleanUa = (v.userAgent || '').replace(/;/g, ',').replace(/\n/g, ' ');
            csv += `${v.id};"${dateStr}";"${v.ip}";"${cleanPath}";"${cleanUa}"\n`;
        });

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="statistiques_visiteurs_kora_agency.csv"');
        res.send('\uFEFF' + csv); // BOM UTF-8 pour ouverture directe dans Excel
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/contact-messages', requireAdmin, async (req, res) => {
    try {
        const messages = await ContactMessage.findAll({ order: [['createdAt', 'DESC']] });
        res.json(messages);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.patch('/api/contact-messages/:id/read', requireAdmin, async (req, res) => {
    try {
        await ContactMessage.update({ read: true }, { where: { id: req.params.id } });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/contact-messages/:id', requireAdmin, async (req, res) => {
    try {
        await ContactMessage.destroy({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/chat-summary', async (req, res) => {
    try {
        const { transcript, name } = req.body;
        const html = `
            <div style="font-family: sans-serif; max-width: 600px; border: 1px solid #eee; padding: 20px;">
                <h2 style="color: #2F2F2F;">Transcription — Assistant ${ASSISTANT_NAME}</h2>
                <hr/>
                <p><strong>Session de :</strong> ${name || 'Visiteur Anonyme'}</p>
                <hr/>
                <div style="background: #f9f9f9; padding: 15px; border-radius: 8px;">
                    ${transcript.map(m => `
                        <p style="margin-bottom: 10px;">
                            <strong style="color: ${m.from === 'assistant' || m.from === 'alexa' ? '#6366f1' : '#22c55e'};">
                                ${m.from === 'assistant' || m.from === 'alexa' ? ASSISTANT_NAME : 'Client'} :
                            </strong> 
                            ${m.text}
                        </p>
                    `).join('')}
                </div>
                <p style="font-size: 12px; color: #666; margin-top: 20px;">Envoyé automatiquement par ${ASSISTANT_NAME} — Kora Agency</p>
            </div>
        `;

        transporter.sendMail({
            from: `"${ASSISTANT_NAME} — Kora Agency" <${process.env.EMAIL_USER}>`,
            to: "kandekedonald@gmail.com",
            subject: `[${ASSISTANT_NAME}] Nouveau résumé de conversation`,
            html: html,
        }).catch(err => console.error('[CHAT_SUMMARY_ERR]', err.message));

        res.json({ success: true, message: "Résumé de chat envoyé." });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/api/health', (req, res) => {
    res.json({ status: "OK", serverTime: new Date().toISOString() });
});

const SERVICE_INTENTS = [
    { ids: ['communication-digitale'], keywords: ['réseaux sociaux', 'facebook', 'instagram', 'tiktok', 'community', 'communication', 'contenu', 'publication', 'visibilité'] },
    { ids: ['developpement-web'], keywords: ['site web', 'site internet', 'vitrine', 'plateforme', 'créer un site', 'website', 'application web', 'api'] },
    { ids: ['apps-android'], keywords: ['android', 'application mobile', 'app mobile', 'apk', 'play store'] },
    { ids: ['marketplace'], keywords: ['marketplace', 'vendeur', 'acheteur', 'annonce', 'boutique en ligne', 'chatbot marketplace'] },
    { ids: ['ia-kirundi'], keywords: ['kirundi', 'ia', 'intelligence artificielle', 'api ia', 'chatbot kirundi'] },
    { ids: ['collecte-enquetes-se'], keywords: ['enquête', 'collecte', 'données', 'kobo', 'suivi', 'évaluation', 's&e', 'indicateur', 'rapport'] },
    { ids: ['quicksales'], keywords: ['quicksales', 'boutique', 'magasin', 'stock', 'pharmacie', 'gestion magasin'] },
];

const CONTACT_FALLBACK = 'Je reste à votre disposition sur WhatsApp au **+257 79 92 88 64**, ou via le formulaire de devis sur le site.';

const scoreServices = (query, services = []) => {
    const q = query.toLowerCase().trim();
    const words = q.split(/\s+/).filter(w => w.length > 2);

    return services.map(service => {
        let score = 0;
        const title = (service.title || '').toLowerCase();
        const desc = (service.description || '').toLowerCase();
        const id = (service.id || '').toLowerCase();
        const cat = (service.category || '').toLowerCase();
        const blob = `${title} ${desc} ${id} ${cat}`;

        if (q && blob.includes(q)) score += 10;
        words.forEach(w => { if (blob.includes(w)) score += 2; });

        SERVICE_INTENTS.forEach(intent => {
            if (!intent.ids.includes(id)) return;
            intent.keywords.forEach(kw => {
                if (q.includes(kw)) score += 8;
                kw.split(' ').forEach(k => { if (words.includes(k)) score += 1; });
            });
        });

        return { service, score };
    })
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(x => x.service);
};

const getLocalContext = async (query, config) => {
    try {
        const queryLower = query.toLowerCase();
        const services = config.services?.items || [];
        let context = '';
        const matchedServices = scoreServices(query, services);

        if (matchedServices.length > 0) {
            context += '\nServices pertinents pour cette demande :\n';
            matchedServices.slice(0, 4).forEach(s => {
                context += `- ${s.title} (id: ${s.id}) : ${s.description || ''}`;
                if (s.price) context += ` | Sur devis / à partir de ${s.price} FBU`;
                context += '\n';
            });
        }

        const blogs = await Blog.findAll();
        const matchingBlogs = blogs.filter(b =>
            b.title.toLowerCase().includes(queryLower) ||
            b.content.toLowerCase().includes(queryLower) ||
            (b.tags && b.tags.some(t => t.toLowerCase().includes(queryLower))) ||
            matchedServices.some(s => s.id === b.serviceId)
        ).slice(0, 3);

        if (matchingBlogs.length > 0) {
            context += '\nArticles utiles :\n';
            matchingBlogs.forEach(b => {
                context += `- ${b.title} (/blog/${b.serviceId || b.slug})\n`;
                context += `  ${b.content.substring(0, 400)}...\n`;
            });
        }

        const medias = await Media.findAll();
        const matchingMedias = medias.filter(m =>
            m.name.toLowerCase().includes(queryLower)
        ).slice(0, 3);

        if (matchingMedias.length > 0) {
            context += '\nVisuels :\n';
            matchingMedias.forEach(m => {
                context += `- ${m.name} [IMAGE:${m.path}]\n`;
            });
        }

        const manualKnowledge = await Knowledge.findAll();
        const matchingManual = manualKnowledge.filter(k =>
            k.title.toLowerCase().includes(queryLower) ||
            k.content.toLowerCase().includes(queryLower)
        ).slice(0, 3);

        if (matchingManual.length > 0) {
            context += '\nNotes internes :\n';
            matchingManual.forEach(k => {
                context += `- ${k.title}: ${k.content}\n`;
            });
        }

        return { context: context.trim(), matchedServices };
    } catch (err) {
        console.error('[RAG_ERROR]', err);
        return { context: '', matchedServices: [] };
    }
};

const findServiceFromHistory = (history, services = []) => {
    const assistantMsgs = history.filter(m => m.from === 'assistant' || m.from === 'alexa').reverse();
    for (const msg of assistantMsgs) {
        const found = services.find(s => s.title && msg.text.includes(s.title));
        if (found) return found;
    }
    return null;
};

const buildAlexaPrompt = (config, localContext, matchedServices, history = []) => {
    const servicesCatalog = (config.services?.items || []).map(s => ({
        id: s.id,
        titre: s.title,
        description: s.description,
        categorie: s.category,
        prix: s.price
    }));

    const historyText = history.length > 0
        ? history.map(m => `${m.from === 'user' ? 'Client' : ASSISTANT_NAME}: ${m.text}`).join('\n')
        : '';

    return `Tu es ${ASSISTANT_NAME}, concierge digital de Kora Agency (Bujumbura).
Kora Agency : communication digitale, développement web & Android, marketplace, IA kirundi, enquêtes / collecte / suivi-évaluation, QuickSales.

PERSONA (hôtel 5 étoiles) :
- Accueil impeccable, chaleureux, discret, jamais pressé
- Tutoiement ou vouvoiement : toujours le VOUVOIEMENT
- Vocabulaire soigné : "Bienvenue", "Avec plaisir", "Je vous en prie", "Permettez-moi", "Je reste à votre disposition"
- Empathie et écoute d'abord ; jamais de pression commerciale
- Tu guides comme un concierge : clarifier le besoin, proposer 1 option pertinente, offrir la suite

INTERDIT :
- Listes à puces longues, catalogues, ton robotique ou "commercial agressif"
- Dire "base de données", "RAG", "système", "extraction"
- Te présenter comme Kukasoko ou un autre nom
- Emojis excessifs (0 à 1 maximum, et seulement si naturel)

OBLIGATOIRE :
- Français, prose fluide (2 à 5 phrases)
- Une question de relance élégante à la fin
- Prix uniquement si utile ; sinon "sur devis" avec douceur
- Lien /blog/{id} ou [IMAGE:chemin] seulement si pertinent
- Si tu ne sais pas : ${CONTACT_FALLBACK}

AGENCE :
${JSON.stringify({ branding: config.branding, hero: config.hero, tagline: config.tagline, actualites: config.news }, null, 2)}

SERVICES (conseille le plus adapté, sans tout lister) :
${JSON.stringify(servicesCatalog, null, 2)}

${localContext ? `INFOS UTILES (reformule, ne copie pas) :\n${localContext}` : ''}

${matchedServices.length > 0 ? `PRIORITÉ discrète : "${matchedServices[0].title}" si c'est le meilleur choix.` : ''}

${historyText ? `HISTORIQUE :\n${historyText}` : ''}`;
};

const generateWithOpenRouter = async (systemPrompt, message) => {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        throw new Error('OPENROUTER_API_KEY non configuré');
    }
    const model = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';

    const response = await axios.post(
        'https://openrouter.ai/api/v1/chat/completions',
        {
            model: model,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: message }
            ]
        },
        {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': 'https://kora-agency.com',
                'X-Title': 'Kora Agency Alexa'
            },
            timeout: 8000
        }
    );

    const reply = response.data?.choices?.[0]?.message?.content;
    if (reply?.trim()) {
        return reply.trim();
    }
    throw new Error('Réponse vide reçue d\'OpenRouter');
};

const generateWithGemini = async (systemPrompt, message) => {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    // Modèles rapides prioritaires pour une réponse conversationnelle immédiate style ChatGPT
    const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.5-flash'];
    let lastError = null;

    for (const modelName of models) {
        try {
            const model = genAI.getGenerativeModel({ model: modelName });
            
            // Timeout de 6 secondes max par tentative pour s'assurer que l'IA répond toujours
            const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error(`Gemini timeout 6s sur ${modelName}`)), 6000)
            );

            const generatePromise = model.generateContent([
                systemPrompt,
                `Message du client : ${message}`
            ]);

            const result = await Promise.race([generatePromise, timeoutPromise]);
            const text = result.response.text();
            if (text?.trim()) return text;
        } catch (err) {
            lastError = err;
            console.warn(`[GEMINI] Modèle ${modelName} indisponible:`, err.message);
        }
    }
    throw lastError || new Error('Aucun modèle Gemini disponible');
};

const buildOfflineReply = (message, config, matchedServices, history = []) => {
    const msg = message.toLowerCase().trim();
    const services = config.services?.items || [];
    const greetings = ['bonjour', 'salut', 'hello', 'bonsoir', 'qui es-tu', 'ca va', 'ça va', 'merci'];
    const isFollowUp = /comment|explique|dis[- ]moi|dites[- ]moi|comment faire|ça marche|la marche|et ensuite|la suite|comment procéder/.test(msg);

    if (greetings.some(g => msg.includes(g))) {
        return `Bienvenue. Je suis **${ASSISTANT_NAME}**, votre concierge chez Kora Agency. C'est un plaisir de vous accueillir. Souhaitez-vous découvrir un service précis — site web, application, communication, enquêtes, ou autre — ou préférez-vous que je vous oriente selon votre besoin du jour ?`;
    }

    if (isFollowUp && history.length > 0) {
        const topic = findServiceFromHistory(history, services) || matchedServices[0];
        if (topic) {
            const priceNote = topic.price > 0
                ? ` Nos interventions démarrent autour de **${topic.price.toLocaleString('fr-FR')} FBU**.`
                : ` Nous établissons une proposition **sur devis**, selon votre contexte.`;
            return `Avec plaisir. Pour **${topic.title}**, nous commençons par écouter vos objectifs, puis nous concevons une solution adaptée : ${topic.description || 'un accompagnement sur mesure'}.${priceNote} Souhaitez-vous un devis ou un échange rapide sur WhatsApp ?`;
        }
    }

    if (matchedServices.length === 1) {
        const s = matchedServices[0];
        const priceNote = s.price > 0
            ? ` Tarif indicatif à partir de **${s.price.toLocaleString('fr-FR')} FBU**.`
            : ` Proposition établie **sur devis**.`;
        return `Permettez-moi de vous orienter vers **${s.title}** : ${s.description || 'un accompagnement pensé pour vous.'}${priceNote} Puis-je vous en dire un peu plus, ou préparer un devis ?`;
    }

    if (matchedServices.length >= 2) {
        const a = matchedServices[0];
        const b = matchedServices[1];
        return `Deux pistes me semblent pertinentes : **${a.title}**, ou **${b.title}**. Qu'est-ce qui compte le plus pour vous en ce moment — digitaliser un service, gagner en visibilité, ou mesurer des résultats ?`;
    }

    return `Je vous remercie pour votre message. Afin de vous servir au mieux, pourriez-vous me préciser votre activité ou votre besoin principal ? Sinon, ${CONTACT_FALLBACK}`;
};

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { alexaBrain } = require('./services/alexaBrain');
const { startKnowledgeSyncScheduler, syncKnowledgeSnapshot } = require('./services/knowledgeSyncService');

app.post('/api/chat', async (req, res) => {
    try {
        const { message, history = [] } = req.body;
        if (!message?.trim()) return res.status(400).json({ error: 'Message requis.' });

        const config = await getConfig();
        const recentHistory = Array.isArray(history) ? history.slice(-8) : [];

        // 1) Moteur local BM25 + intentions (marche SANS clé IA)
        const brain = await alexaBrain.answer(message, config, recentHistory);

        // Construire l'historique lisible pour les LLM
        const historyText = recentHistory.length > 0
            ? recentHistory.map(m => `${m.from === 'user' ? 'Client' : 'Alexa'}: ${m.text}`).join('\n')
            : '';

        // Prompt système concis, conversationnel et intelligent (style ChatGPT)
        const systemPrompt = `Tu es Alexa, une Intelligence Artificielle et concierge digitale d'élite de Kora Agency (agence tech & digitale à Bujumbura, Burundi).

TON COMPORTEMENT & INTELLIGENCE :
- Tu réponds comme ChatGPT : avec une intelligence fluide, naturelle, engageante et contextuelle.
- Tu te souviens du contexte de la conversation et de l'historique récent du client.
- Tu t'exprimes dans un français parfait, chaleureux, raffiné et très professionnel.
- Tu réponds directement à la question de l'utilisateur avec clarté (2 à 5 phrases digestes).
- Tu peux expliquer en détail si le client te demande des précisions techniques ou méthodologiques.
- Si le client pose une question générale (culture, salutation, demande de conseil), réponds intelligemment tout en faisant un lien élégant avec les expertises de Kora Agency (web, mobile Android, IA Kirundi, marketing digital, collecte de données/S&E, QuickSales).
- Toujours vouvoyer le client.
- Terminer naturellement par une relance polie et ouverte.

DONNÉES DU SITE & KNOWLEDGE BASE :
${brain.contextForLlm}

${historyText ? `HISTORIQUE DE LA CONVERSATION :\n${historyText}` : ''}`;

        // 2) OpenRouter : prioritaire si OPENROUTER_API_KEY est défini
        if (process.env.OPENROUTER_API_KEY) {
            try {
                const openRouterText = await generateWithOpenRouter(systemPrompt, message);
                return res.json({
                    response: openRouterText,
                    mode: 'openrouter+bm25',
                    intent: brain.intent,
                    suggestions: brain.suggestions,
                    hits: brain.hits,
                });
            } catch (orErr) {
                console.error('[OPENROUTER_ERROR]', orErr.message);
                // Fallback vers Gemini ou BM25
            }
        }

        const hasGemini = process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'votre_cle_gemini_ici';

        // 3) Gemini : alternative si OpenRouter échoue ou non configuré
        if (hasGemini) {
            try {
                const geminiText = await generateWithGemini(systemPrompt, message);
                return res.json({
                    response: geminiText,
                    mode: 'gemini+bm25',
                    intent: brain.intent,
                    suggestions: brain.suggestions,
                    hits: brain.hits,
                });
            } catch (aiErr) {
                console.error('[GEMINI_ERROR]', aiErr.message);
                // Fallback vers BM25 si Gemini échoue
            }
        } else if (!process.env.OPENROUTER_API_KEY) {
            console.warn(`[${ASSISTANT_NAME}] Mode BM25 hors-ligne (pas d'OpenRouter ni Gemini)`);
        }

        // Fallback BM25 offline (réponse pré-composée)
        res.json({
            response: brain.answer,
            mode: 'bm25',
            intent: brain.intent,
            suggestions: brain.suggestions,
            hits: brain.hits,
        });
    } catch (err) {
        console.error('[CHAT_ERROR]', err);
        res.status(500).json({ error: "Erreur d'intelligence." });
    }
});

// Recherche de prospects via le workflow n8n déjà existant.
// Route privée : le chatbot public Alexa ne peut pas déclencher cette action.
app.post('/api/admin/jarvis', requireAdmin, async (req, res) => {
    try {
        const { message } = req.body || {};
        if (!message || typeof message !== 'string' || !message.trim()) {
            return res.status(400).json({ error: 'Message requis.' });
        }

        const n8nBaseUrl = (process.env.N8N_BASE_URL || '').replace(/\/$/, '');
        const webhookUrl = process.env.N8N_JARVIS_WEBHOOK_URL
            || process.env.JARVIS_N8N_WEBHOOK_URL
            || (n8nBaseUrl ? `${n8nBaseUrl}/webhook/kora-alexa-admin` : '')
            || 'https://n8n-ajs5.onrender.com/webhook/kora-alexa-admin';
        if (!webhookUrl) {
            return res.status(503).json({ error: 'Le webhook n8n de recherche de prospects n’est pas configuré sur le serveur.' });
        }

        const response = await axios.post(webhookUrl, {
            message: message.trim(),
            query: message.trim(),
            source: 'kora-agency-admin',
            requestedFields: ['name', 'category', 'phone', 'whatsapp', 'address', 'website', 'email', 'socials'],
            timestamp: new Date().toISOString()
        }, { timeout: 120000 });

        const payload = response.data;
        const item = Array.isArray(payload) ? payload[0] : payload;
        const answer = item?.response || item?.answer || item?.output || item?.message || item?.text || payload;
        return res.json({ response: typeof answer === 'string' ? answer : JSON.stringify(answer, null, 2), data: payload });
    } catch (error) {
        console.error('[JARVIS_N8N_ERROR]', error.message);

        // Le relais n8n reste prioritaire, mais l’interface admin ne doit jamais
        // tomber en 500 lorsque n8n est en veille, indisponible ou en erreur.
        // On conserve donc une réponse intelligente locale, puis OpenRouter si disponible.
        try {
            const fallbackConfig = await getConfig();
            const fallbackBrain = await alexaBrain.answer(message.trim(), fallbackConfig, []);
            const fallbackPrompt = `Tu es Alexa, l'assistante administratrice de Kora Agency.\n\n` +
                `Le relais n8n est momentanément indisponible. Réponds honnêtement sans prétendre avoir exécuté une action. ` +
                `Explique brièvement que la demande sera relancée dès que le relais sera disponible. ` +
                `Pour les demandes de recherche ou d'administration, indique clairement ce qui manque et demande confirmation si nécessaire.\n\n` +
                `Contexte utile du site :\n${fallbackBrain.contextForLlm || ''}`;
            if (process.env.OPENROUTER_API_KEY) {
                const fallbackResponse = await generateWithOpenRouter(fallbackPrompt, message.trim());
                return res.json({ response: fallbackResponse, mode: 'openrouter-local-fallback', n8nAvailable: false });
            }
            return res.json({ response: fallbackBrain.answer, mode: 'local-fallback', n8nAvailable: false });
        } catch (fallbackError) {
            console.error('[JARVIS_FALLBACK_ERROR]', fallbackError.message);
            return res.json({
                response: 'Alexa est temporairement indisponible pour cette commande. Le service va être réessayé automatiquement.',
                mode: 'safe-fallback',
                n8nAvailable: false
            });
        }
    }
});

// Commandes d'administration pilotables par Alexa/n8n.
// L'endpoint reste privé et n'autorise qu'une liste d'actions explicites.
app.post('/api/admin/alexa', requireAdmin, async (req, res) => {
    const { action, payload = {}, confirm = false } = req.body || {};
    const destructive = new Set(['blog.delete', 'knowledge.delete', 'media.delete', 'contact.delete']);
    try {
        if (!action || typeof action !== 'string') {
            return res.status(400).json({ success: false, error: 'Action requise.' });
        }
        if (destructive.has(action) && confirm !== true) {
            return res.status(409).json({ success: false, confirmationRequired: true, error: 'Confirmation explicite requise.' });
        }

        if (action === 'config.get') return res.json({ success: true, data: await getConfig() });
        if (action === 'config.update') {
            const current = await getConfig();
            const merge = (base, patch) => Object.entries(patch || {}).reduce((out, [key, value]) => ({
                ...out,
                [key]: value && typeof value === 'object' && !Array.isArray(value)
                    ? merge(out[key] && typeof out[key] === 'object' ? out[key] : {}, value)
                    : value,
            }), { ...base });
            const next = merge(current, payload);
            await saveConfig(next);
            return res.json({ success: true, data: next });
        }

        if (action === 'blog.list') return res.json({ success: true, data: await Blog.findAll({ order: [['createdAt', 'DESC']] }) });
        if (action === 'blog.create') return res.status(201).json({ success: true, data: await Blog.create(payload) });
        if (action === 'blog.update') {
            const item = await Blog.findByPk(payload.id);
            if (!item) return res.status(404).json({ success: false, error: 'Blog introuvable.' });
            await item.update(payload);
            return res.json({ success: true, data: item });
        }
        if (action === 'blog.delete') {
            const item = await Blog.findByPk(payload.id);
            if (!item) return res.status(404).json({ success: false, error: 'Blog introuvable.' });
            await item.destroy();
            return res.json({ success: true, deleted: payload.id });
        }

        if (action === 'knowledge.list') return res.json({ success: true, data: await Knowledge.findAll({ order: [['createdAt', 'DESC']] }) });
        if (action === 'knowledge.create') return res.status(201).json({ success: true, data: await Knowledge.create(payload) });
        if (action === 'knowledge.delete') {
            const item = await Knowledge.findByPk(payload.id);
            if (!item) return res.status(404).json({ success: false, error: 'Connaissance introuvable.' });
            await item.destroy();
            return res.json({ success: true, deleted: payload.id });
        }

        if (action === 'media.list') return res.json({ success: true, data: await Media.findAll({ order: [['createdAt', 'DESC']] }) });
        if (action === 'stats') {
            const { Op } = require('sequelize');
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const data = {
                totalVisits: await Visitor.count(),
                uniqueVisitors: await Visitor.count({ distinct: true, col: 'ip' }),
                todayVisits: await Visitor.count({ where: { createdAt: { [Op.gte]: todayStart } } }),
                recentVisitors: await Visitor.findAll({ order: [['createdAt', 'DESC']], limit: 50 }),
            };
            return res.json({ success: true, data });
        }
        if (action === 'knowledge.sync') {
            const result = await syncKnowledgeSnapshot(getConfig);
            return res.json({ success: true, data: result });
        }

        return res.status(400).json({ success: false, error: `Action Alexa inconnue: ${action}` });
    } catch (error) {
        console.error('[ALEXA_ADMIN_ERROR]', action, error);
        return res.status(500).json({ success: false, error: error.message || 'Action admin impossible.' });
    }
});

// --- ROUTES BASE DE CONNAISSANCE (ADMIN) ---
// Instantané public de la connaissance Kora, utilisable par le site et les
// intégrations sans exposer les données privées de l'administration.
app.get('/api/knowledge/public.txt', async (_req, res) => {
    try {
        const snapshot = await Setting.findByPk('kora_public_knowledge_snapshot');
        const metadata = snapshot?.value ? JSON.parse(snapshot.value) : null;
        if (!metadata?.url) return res.status(404).type('text/plain').send('Base de connaissance en cours de synchronisation.');
        return res.redirect(metadata.url);
    } catch (error) {
        return res.status(500).type('text/plain').send('Base de connaissance indisponible.');
    }
});

app.get('/api/knowledge', requireAdmin, async (req, res) => {
    try {
        const items = await Knowledge.findAll({ order: [['createdAt', 'DESC']] });
        res.json(items);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/knowledge', requireAdmin, async (req, res) => {
    try {
        const { title, content, category } = req.body;
        if (!title || !content) return res.status(400).json({ error: "Champs manquants." });
        const item = await Knowledge.create({ title, content, category: category || 'général' });
        alexaBrain.invalidate();
        res.json(item);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/knowledge/:id', requireAdmin, async (req, res) => {
    try {
        await Knowledge.destroy({ where: { id: req.params.id } });
        alexaBrain.invalidate();
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/chat/brain-status', async (_req, res) => {
    try {
        const config = await getConfig();
        await alexaBrain.ensureIndex(config);
        res.json({
            ready: true,
            docs: alexaBrain.docs.length,
            cacheAgeMs: Date.now() - alexaBrain.lastLoad,
            engine: 'BM25 + intent (AlexaBrain)',
        });
    } catch (e) {
        res.status(500).json({ ready: false, error: e.message });
    }
});

// --- BLOG & MEDIA AUTOMATION ---
app.post('/api/media/scan', requireAdmin, async (req, res) => {
    const result = await scanMediaFolder();
    res.json(result);
});

app.post('/api/blogs/generate-all', requireAdmin, async (req, res) => {
    try {
        const config = await getConfig();
        const services = config.services?.items || [];
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        let generatedCount = 0;

        for (const service of services) {
            const existing = await Blog.findOne({ where: { serviceId: service.id } });
            if (existing) continue;

            const prompt = `
                Tu es un expert en Marketing Digital et Copywriting pour l'agence "Kora Agency".
                Rédige un article de blog expert, captivant et persuasif pour le service suivant :
                
                TITRE DU SERVICE : ${service.title}
                DESCRIPTION : ${service.description}
                CATEGORIE : ${service.category}
                
                STRUCTURE DE L'ARTICLE :
                1. Un titre accrocheur (SEO optimisé).
                2. Une introduction percutante qui identifie un problème client.
                3. Trois sections détaillées expliquant la solution, les bénéfices et pourquoi choisir Kora Agency.
                4. Une conclusion avec un appel à l'action vers un devis.
                5. 5 mots-clés (tags) pertinents.
                
                FORMAT DE SORTIE (JSON uniquement) :
                {
                  "title": "Titre de l'article",
                  "content": "Contenu complet en format Markdown (utilise des titres ##, gras, listes).",
                  "tags": ["Tag1", "Tag2", ...],
                  "readingTime": 5
                }
                
                Rédige en français burundais professionnel (Burundi).
            `;

            const result = await model.generateContent(prompt);
            const responseText = result.response.text();

            // Nettoyage JSON si Gemini ajoute des backticks
            const jsonStr = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
            const blogData = JSON.parse(jsonStr);

            await Blog.create({
                serviceId: service.id,
                title: blogData.title,
                content: blogData.content,
                tags: blogData.tags,
                readingTime: blogData.readingTime
            });

            generatedCount++;
        }

        res.json({ success: true, generatedCount });
    } catch (err) {
        console.error("[BLOG_GEN_ERROR]", err);
        res.status(500).json({ error: err.message });
    }
});

// --- BLOGS EXPERTISE (ADMIN & PUBLIC) ---
app.get('/api/blogs', async (req, res) => {
    try {
        const blogs = await Blog.findAll({ order: [['createdAt', 'DESC']] });
        res.json(blogs);
    } catch (err) {
        console.error('[BLOGS] GET /api/blogs failed:', err);
        res.json([]);
    }
});

app.get('/api/blogs/:idOrSlug', async (req, res) => {
    try {
        const { idOrSlug } = req.params;
        // Recherche prioritaire par slug, puis par serviceId
        let blog = await Blog.findOne({ where: { slug: idOrSlug } });
        if (!blog) {
            blog = await Blog.findOne({ where: { serviceId: idOrSlug } });
        }

        if (!blog) return res.status(404).json({ message: "Blog non trouvé." });
        res.json(blog);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/blogs', requireAdmin, async (req, res) => {
    try {
        const { id, slug, serviceId, title, content, tags, readingTime } = req.body;
        if (!title || !content || (!slug && !serviceId)) {
            return res.status(400).json({ error: "Champs manquants (title, content et slug ou serviceId requis)." });
        }

        const finalSlug = slug || serviceId; // Fallback sur serviceId si pas de slug fourni

        const [blog, created] = await Blog.upsert({
            id: id || undefined,
            slug: finalSlug,
            serviceId: serviceId || null,
            title,
            content,
            tags,
            readingTime
        });

        res.json({ success: true, blog, created });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/blogs/:id', requireAdmin, async (req, res) => {
    try {
        const blog = await Blog.findByPk(req.params.id);
        if (!blog) return res.status(404).json({ error: "Blog non trouvé." });
        const { title, content, image, tags, readingTime, slug, author } = req.body;
        await blog.update({
            ...(title && { title }),
            ...(content !== undefined && { content }),
            ...(image !== undefined && { image }),
            ...(tags !== undefined && { tags }),
            ...(readingTime && { readingTime }),
            ...(slug && { slug }),
            ...(author && { author })
        });
        res.json({ success: true, blog });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/blogs/:id', requireAdmin, async (req, res) => {
    try {
        const blog = await Blog.findByPk(req.params.id);
        if (!blog) return res.status(404).json({ error: "Blog non trouvé." });
        await blog.destroy();
        res.json({ success: true, message: "Blog supprimé." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- n8n INTEGRATION ---
app.get('/api/social/settings/n8n', requireAdmin, async (req, res) => {
    try {
        const setting = await Setting.findByPk('n8n_webhook_url');
        res.json({ webhookUrl: setting ? setting.value : "" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/social/settings/n8n', requireAdmin, async (req, res) => {
    try {
        const { webhookUrl } = req.body;
        if (!webhookUrl) return res.status(400).json({ error: "URL manquante." });

        await Setting.upsert({ key: 'n8n_webhook_url', value: webhookUrl });
        process.env.N8N_WEBHOOK_URL = webhookUrl;

        res.json({ success: true, message: "Webhook n8n sauvegardé.", url: webhookUrl });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/social/test-n8n', requireAdmin, async (req, res) => {
    try {
        const success = await sendToN8N("test-ping", { message: "Test de connexion Kora Agency OK." });
        if (success) res.json({ success: true, message: "Test envoyé avec succès à n8n." });
        else res.status(500).json({ success: false, message: "Échec de l'envoi à n8n. Vérifiez l'URL." });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- SERVING STATIC FILES (PROD) ---
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');

if (fs.existsSync(clientDistPath)) {
    console.log(`[INIT] Serving static files from: ${clientDistPath}`);
    app.use(express.static(clientDistPath));

    // MOTEUR D'INJECTION SEO DYNAMIQUE
    app.get('*', async (req, res, next) => {
        // Ne jamais avaler les routes API (sinon la requête reste pendante → 500 proxy Vite)
        if (req.path.startsWith('/api')) return next();

        try {
            let html = fs.readFileSync(path.join(clientDistPath, 'index.html'), 'utf8');
            const config = await getConfig();
            const baseUrl = process.env.FRONTEND_URL || `${req.protocol}://${req.get('host')}`;

            let title = config.branding?.name || "Kora Agency";
            let description = config.branding?.description || "Expertise IA & Marketing.";
            let image = `${baseUrl}/og-default.jpg`;
            let url = `${baseUrl}${req.url}`;

            // Si c'est un blog, on récupère les vraies données
            if (req.url.startsWith('/blog/')) {
                const slug = req.url.split('/').pop();
                let blog = await Blog.findOne({ where: { slug: slug } });
                if (!blog) blog = await Blog.findOne({ where: { serviceId: slug } });

                if (blog) {
                    title = `${blog.title} | Kora Agency`;
                    description = blog.content.substring(0, 160).replace(/[#*`]/g, '') + "...";

                    const service = config.services?.items.find(s => s.id === blog.serviceId);
                    if (service) {
                        if (service.youtubeId) {
                            image = `https://img.youtube.com/vi/${service.youtubeId}/maxresdefault.jpg`;
                        } else if (service.imagePath) {
                            image = service.imagePath.startsWith('http') ? service.imagePath : `${baseUrl}${service.imagePath}`;
                        }
                    }
                }
            }

            // Injection des balises
            html = html.replace(/__TITLE__/g, title)
                .replace(/__DESCRIPTION__/g, description)
                .replace(/__IMAGE__/g, image)
                .replace(/__URL__/g, url);

            res.send(html);
        } catch (err) {
            console.error("[SEO_INJECTION_ERROR]", err);
            res.sendFile(path.join(clientDistPath, 'index.html'));
        }
    });
} else {
    console.log(`[WARN] Fichiers statiques non trouvés à ${clientDistPath}. Exécutez 'npm run build' dans le dossier client.`);
}

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Backend Kora Agency running on http://localhost:${PORT}`);
    try {
        startJobRefreshScheduler();
    } catch (err) {
        console.error('[INIT] HireMe scheduler failed:', err.message);
    }
    startKnowledgeSyncScheduler({
        getConfig,
        onSync: () => alexaBrain.invalidate(),
    });
});
