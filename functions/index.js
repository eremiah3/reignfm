require("dotenv").config();
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const nodemailer = require("nodemailer");

// Maps each Firestore form collection to its email subject
const SUBJECTS = {
  contactMessages: "New REIGNFM contact message",
  partnershipEnquiries: "New REIGNFM advertising enquiry",
  musicRequests: "New song request",
  listenerShoutouts: "New shout-out",
  listenerFeedback: "New feedback",
};

// Change this to the email address that should receive form submissions
const TO_EMAIL = "agboolagbolahan14@gmail.com";

exports.sendFormEmail = onDocumentCreated(
  { document: "{collection}/{id}" },
  async (event) => {
    const { collection } = event.params;
    const data = event.data.data();

    // Only handle known form collections
    if (!(collection in SUBJECTS)) {
      return null;
    }

    const gmailUser = process.env.GMAIL_USER;
    const gmailPass = process.env.GMAIL_PASS;

    if (!gmailUser || !gmailPass) {
      console.error("Gmail SMTP credentials are not configured.");
      return null;
    }

    let transporter;
    try {
      transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });

      const fields = Object.entries(data)
        .filter(([k]) => k !== "status" && k !== "createdAt")
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n");

      await transporter.sendMail({
        from: `REIGNFM <${gmailUser}>`,
        to: TO_EMAIL,
        subject: SUBJECTS[collection],
        text: `
New submission from ${collection}:

${fields}
        `,
      });

      console.log(`Email sent for ${collection}`);
      return null;
    } catch (err) {
      console.error("Gmail SMTP failed:", err);
      return null;
    }
  }
);
