const fs = require("fs");
const { google } = require("googleapis");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;

// ملفات الخرج
const txtFile = "emails.txt";
const csvFile = "emails.csv";

// CSV writer
const csvWriter = createCsvWriter({
  path: csvFile,
  header: [{ id: "email", title: "Email" }],
});

// اقرأ التوكن (Access + Refresh Token)
const TOKEN_PATH = "token.json";
const tokens = JSON.parse(fs.readFileSync(TOKEN_PATH));

const oAuth2Client = new google.auth.OAuth2();
oAuth2Client.setCredentials(tokens);

const gmail = google.gmail({ version: "v1", auth: oAuth2Client });

async function getEmailsByLabel(label) {
  let emails = [];
  let nextPageToken = null;

  do {
    const res = await gmail.users.messages.list({
      userId: "me",
      labelIds: [label],
      maxResults: 100,
      pageToken: nextPageToken,
    });

    const messages = res.data.messages || [];
    nextPageToken = res.data.nextPageToken;

    for (let msg of messages) {
      const messageDetail = await gmail.users.messages.get({
        userId: "me",
        id: msg.id,
        format: "metadata",
        metadataHeaders: label === "SENT" ? ["To"] : ["From"],
      });

      const headerName = label === "SENT" ? "To" : "From";
      const header = messageDetail.data.payload.headers.find(
        (h) => h.name === headerName
      );

      if (header) {
        // استخراج الإيميل فقط بدون الاسم
        const match = header.value.match(/<(.+)>/);
        const email = match ? match[1] : header.value;
        emails.push(email);
      }
    }

    console.log(`Fetched ${emails.length} emails from ${label}...`);
  } while (nextPageToken);

  return emails;
}

async function main() {
  try {
    // جلب رسائل الواردة
    const inboxEmails = await getEmailsByLabel("INBOX");
    // جلب الرسائل المرسلة
    const sentEmails = await getEmailsByLabel("SENT");

    // دمج القائمتين وحذف المكرر
    const allEmails = [...new Set([...inboxEmails, ...sentEmails])];

    // حفظ TXT
    fs.writeFileSync(txtFile, allEmails.join("\n"));
    console.log(`\nAll emails saved to ${txtFile}`);

    // حفظ CSV
    const records = allEmails.map((e) => ({ email: e }));
    await csvWriter.writeRecords(records);
    console.log(`All emails saved to ${csvFile}`);
  } catch (err) {
    console.error("Error:", err);
  }
}

main();