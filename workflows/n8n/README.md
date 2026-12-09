# n8n workflows

Import `invoice-intake.json` and `approval-notifications.json` into a dedicated local n8n instance. Create a Header Auth credential named `Invoice Audit Webhook Auth`. Set the header name to `Authorization` and its value to `Bearer <INVOICE_AUTOMATION_TOKEN>`, where the token is also set in the Next.js `.env.local`. Select the credential on both webhook nodes and their HTTP Request nodes, then publish both workflows.

The workflows target `http://host.docker.internal:3097` from Docker. Change the HTTP Request URLs if the local app runs on another port or host.

- `POST /webhook/supplier-invoice-intake` accepts `{ "filename": "invoice.pdf", "pdfBase64": "..." }` and passes it to the same local intake as the browser. It returns the invoice ID, audit status, and whether the exact PDF was already processed.
- `POST /webhook/supplier-invoice-approvals` dispatches pending approval events on demand. The same workflow polls every five minutes. The application records a simulated notification once per event and includes it in the invoice audit log.
