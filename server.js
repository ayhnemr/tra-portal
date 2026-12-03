const express = require('express');
const cors = require('cors');
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;
const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID || '1578079841041780837';

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.static(__dirname));

let botReady = false;
let staffCache = [];

let tickets = [
  {
    id: 'TCK-1042',
    type: 'Ticket',
    user: 'Kaya_06',
    discordTag: 'kaya_06',
    subject: 'Rütbe ve Birlik Atama Talebi',
    message: 'Eğitim birliğine katılım sağlamak ve rütbe atama sürecini öğrenmek istiyorum.',
    image: '',
    status: 'Beklemede',
    createdAt: 'Bugün',
    messages: [
      { sender: 'Kaya_06', role: 'Kullanıcı', text: 'Merhaba yetkililer, eğitim birliğine ne zaman alınacağım?', image: '' }
    ]
  },
  {
    id: 'BAN-2089',
    type: 'Ban Affı',
    user: 'ArdaTR',
    discordTag: 'ardatr_dev',
    subject: 'Sunucu Yasaklanma İtirazı',
    message: 'Kuralları yanlış anladığım için özür dilerim, tekrar kurallara uyarak katılmak istiyorum.',
    image: '',
    status: 'Beklemede',
    createdAt: 'Bugün',
    messages: [
      { sender: 'ArdaTR', role: 'Kullanıcı', text: 'Affedilirsem kurallara harfiyen uyacağım.', image: '' }
    ]
  }
];

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

async function refreshStaffList() {
  try {
    if (!GUILD_ID || !client.isReady()) return;
    const guild = await client.guilds.fetch(GUILD_ID);
    await guild.members.fetch();

    const membersWithRole = guild.members.cache.filter(
      (member) => !member.user.bot && member.roles.cache.has(STAFF_ROLE_ID)
    );

    staffCache = membersWithRole.map((member) => ({
      id: member.id,
      username: member.user.username,
      displayName: member.displayName || member.user.globalName || member.user.username,
      avatar: member.user.displayAvatarURL({ extension: 'png', size: 128 }),
      roleName: 'site yöneticisi'
    }));
  } catch (err) {
    console.error('Yetkili listesi cekilirken hata:', err.message);
  }
}

client.once('ready', async () => {
  botReady = true;
  console.log(`TRA Bot aktif: ${client.user.tag}`);
  await refreshStaffList();
  setInterval(refreshStaffList, 60 * 1000);
});

client.on('guildMemberUpdate', async (oldMember, newMember) => {
  if (newMember.guild.id === GUILD_ID) {
    await refreshStaffList();
  }
});

app.get('/api/status', async (req, res) => {
  if (botReady && staffCache.length === 0) {
    await refreshStaffList();
  }
  res.json({
    botOnline: botReady,
    staffRoleId: STAFF_ROLE_ID,
    staff: staffCache
  });
});

app.post('/api/auth/verify', async (req, res) => {
  const { queryName } = req.body || {};
  if (!queryName || !queryName.trim()) {
    return res.status(400).json({ authorized: false, error: 'Kullanıcı adı veya ID gir.' });
  }

  if (botReady) {
    await refreshStaffList();
  }

  const clean = queryName.trim().toLowerCase().replace(/^@/, '');
  const found = staffCache.find(
    (s) =>
      s.id === clean ||
      s.username.toLowerCase() === clean ||
      s.displayName.toLowerCase() === clean
  );

  if (found) {
    return res.json({
      authorized: true,
      staff: found
    });
  }

  return res.status(403).json({
    authorized: false,
    error: 'Bu hesapta "site yöneticisi" rolü bulunamadı.'
  });
});

app.get('/api/tickets', (req, res) => {
  res.json(tickets);
});

app.post('/api/tickets', (req, res) => {
  const { type, user, discordTag, subject, message, image } = req.body || {};
  if (!user || !subject || !message) {
    return res.status(400).json({ error: 'Zorunlu alanları doldur.' });
  }

  const prefix = type === 'Ban Affı' ? 'BAN' : 'TCK';
  const newTicket = {
    id: `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`,
    type: type === 'Ban Affı' ? 'Ban Affı' : 'Ticket',
    user: user.trim(),
    discordTag: (discordTag || user).trim(),
    subject: subject.trim(),
    message: message.trim(),
    image: image || '',
    status: 'Beklemede',
    createdAt: 'Az önce',
    messages: [
      {
        sender: user.trim(),
        role: 'Kullanıcı',
        text: message.trim(),
        image: image || ''
      }
    ]
  };

  tickets.unshift(newTicket);
  res.status(201).json(newTicket);
});

app.post('/api/tickets/:id/messages', (req, res) => {
  const ticket = tickets.find((t) => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Talep bulunamadı.' });

  const { sender, role, text, image } = req.body || {};
  if (!text && !image) {
    return res.status(400).json({ error: 'Mesaj veya görsel ekle.' });
  }

  ticket.messages.push({
    sender: sender || 'Kullanıcı',
    role: role === 'Yetkili' ? 'Yetkili' : 'Kullanıcı',
    text: (text || '').trim(),
    image: image || ''
  });

  res.json(ticket);
});

app.post('/api/tickets/:id/status', (req, res) => {
  const ticket = tickets.find((t) => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Talep bulunamadı.' });

  const { status, staffName } = req.body || {};
  if (!['Onaylandı', 'Reddedildi', 'Beklemede'].includes(status)) {
    return res.status(400).json({ error: 'Geçersiz durum.' });
  }

  ticket.status = status;
  ticket.messages.push({
    sender: staffName || 'Site Yöneticisi',
    role: 'Yetkili',
    text: `Talep durumu "${status}" olarak güncellendi.`,
    image: ''
  });

  res.json(ticket);
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

if (DISCORD_TOKEN) {
  client.login(DISCORD_TOKEN).catch((err) => {
    console.error('Discord bot giris hatasi:', err.message);
  });
} else {
  console.warn('DISCORD_TOKEN tanimli degil; bot baglanamadi.');
}

app.listen(PORT, () => {
  console.log(`TRA Portal sunucusu ${PORT} portunda calisiyor.`);
});
