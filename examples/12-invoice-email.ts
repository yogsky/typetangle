// Invoices are read from Postgres and handed to the mailer. The database is less strict than the mailer: the email may be null,
// the locale is any text, and the driver returns numeric columns as strings.

interface InvoiceEmail {
  number: string;
  email: string;
  locale: "en" | "de" | "fr";
  total: number;
}

const outbox: { to: string; subject: string }[] = [];

const subjects = { en: "Your invoice", de: "Ihre Rechnung", fr: "Votre facture" };
const formatPrice = (amount: number) => `€${amount.toFixed(2)}`;

function sendInvoice({ number, email, locale, total }: InvoiceEmail) {
  outbox.push({ to: email, subject: `${subjects[locale]} ${number} (${formatPrice(total)})` });
}

interface InvoiceRow {
  number: string;
  email: string | null;
  locale: string;
  total: string;
}

export function resendInvoice(invoice: InvoiceRow) {
  sendInvoice(invoice);
}

export function sendMonthlyInvoices(invoices: InvoiceRow[]) {
  for (const invoice of invoices) {
    sendInvoice(invoice);
  }
}

// `locale: "en"` in an object is typed `string`.
const sample = { number: "INV-0001", email: "billing@example.com", locale: "en", total: 49.9 };
export const sendTestInvoice = () => sendInvoice(sample);

export const invoiceLabel = (invoice: InvoiceRow) => `${invoice.number}: ${formatPrice(invoice.total)}`;
