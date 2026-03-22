const amqp = require('amqplib');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');

const ses = new SESClient({ region: process.env.AWS_REGION });
const sns = new SNSClient({ region: process.env.AWS_REGION });

const TEMPLATES = {
  APPOINTMENT_BOOKED:    (d) => ({ subject: 'Appointment Confirmed', body: `Your appointment on ${d.slot_id} is confirmed.` }),
  APPOINTMENT_CANCELLED: (d) => ({ subject: 'Appointment Cancelled', body: `Your appointment has been cancelled.` }),
};

async function sendEmail(to, subject, body) {
  await ses.send(new SendEmailCommand({
    Source: process.env.FROM_EMAIL,
    Destination: { ToAddresses: [to] },
    Message: { Subject: { Data: subject }, Body: { Text: { Data: body } } },
  }));
}

async function sendSMS(phone, message) {
  await sns.send(new PublishCommand({ PhoneNumber: phone, Message: message }));
}

async function start() {
  const conn = await amqp.connect(process.env.RABBITMQ_URL);
  const ch = await conn.createChannel();
  await ch.assertQueue('appointment.events');

  ch.consume('appointment.events', async (msg) => {
    if (!msg) return;
    const { type, data } = JSON.parse(msg.content.toString());
    const template = TEMPLATES[type]?.(data);
    if (template && data.patient_email) {
      await sendEmail(data.patient_email, template.subject, template.body);
    }
    if (template && data.patient_phone) {
      await sendSMS(data.patient_phone, template.body);
    }
    ch.ack(msg);
  });

  console.log('Notification Service listening for events...');
}

start();
