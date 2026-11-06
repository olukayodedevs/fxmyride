// Built-in FxMyRide drafts. Stable IDs prevent duplicates across restarts.
// Existing user edits are preserved because seeding uses INSERT OR IGNORE.
export const defaultMessageTemplates = [
  {
    "id": "fx-default-001",
    "name": "New Inquiry Acknowledgement",
    "channel": "email",
    "subject": "We received your FxMyRide request",
    "body": "Hi {{customer_name}},\n\nThanks for contacting FxMyRide. We received your request and our team will review the details. We will follow up with next steps and availability.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-002",
    "name": "New Inquiry Acknowledgement",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, FxMyRide received your service request. We'll review it and follow up with next steps. Thanks!"
  },
  {
    "id": "fx-default-003",
    "name": "Request More Details",
    "channel": "email",
    "subject": "A few details about your service request",
    "body": "Hi {{customer_name}},\n\nThanks for reaching out. To prepare an accurate estimate, could you reply with your vehicle details, preferred service date, and the address where you need service?\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-004",
    "name": "Estimate Ready",
    "channel": "email",
    "subject": "Your FxMyRide estimate is ready",
    "body": "Hi {{customer_name}},\n\nYour estimate for {{job_title}} is ready. The estimated amount is {{job_price}}.\n\nPlease review the details and let us know if you would like to proceed. Pricing is subject to the scope shown on the estimate.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-005",
    "name": "Estimate Follow-up",
    "channel": "email",
    "subject": "Following up on your FxMyRide estimate",
    "body": "Hi {{customer_name}},\n\nWe're following up on your estimate for {{job_title}}. Do you have any questions, or would you like to schedule the service?\n\nWe'd be happy to help.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-006",
    "name": "Estimate Follow-up",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, checking in about your FxMyRide estimate for {{job_title}}. Reply if you have questions or want to book."
  },
  {
    "id": "fx-default-007",
    "name": "Booking Confirmation",
    "channel": "email",
    "subject": "FxMyRide appointment confirmation",
    "body": "Hi {{customer_name}},\n\nYour appointment for {{job_title}} is confirmed.\n\nDate: {{appointment_date}}\nTime: {{appointment_time}}\nLocation: {{service_location}}\nVehicle: {{vehicle}}\n\nPlease make sure the vehicle is accessible at the scheduled location. Reply if anything needs to change.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-008",
    "name": "Booking Confirmation",
    "channel": "sms",
    "subject": "",
    "body": "FxMyRide: Hi {{customer_name}}, your {{job_title}} is booked for {{appointment_date}} at {{appointment_time}} at {{service_location}}. Reply if details need updating."
  },
  {
    "id": "fx-default-009",
    "name": "Appointment Reminder",
    "channel": "email",
    "subject": "Reminder: your FxMyRide appointment",
    "body": "Hi {{customer_name}},\n\nA friendly reminder that your {{job_title}} appointment is scheduled for {{appointment_date}} at {{appointment_time}}.\n\nService location: {{service_location}}\n\nPlease ensure we can safely access the vehicle. Let us know if you need to reschedule.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-010",
    "name": "Appointment Reminder",
    "channel": "sms",
    "subject": "",
    "body": "FxMyRide reminder: {{job_title}} on {{appointment_date}} at {{appointment_time}}. Location: {{service_location}}. Reply if you need to reschedule."
  },
  {
    "id": "fx-default-011",
    "name": "Technician On The Way",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, your FxMyRide technician is on the way for {{job_title}}. Please ensure the vehicle is accessible. We'll see you soon."
  },
  {
    "id": "fx-default-012",
    "name": "Technician Delayed",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, we're running behind for your {{job_title}} appointment. We're sorry for the inconvenience and will update you with a revised arrival time shortly. — FxMyRide"
  },
  {
    "id": "fx-default-013",
    "name": "Reschedule Request",
    "channel": "email",
    "subject": "Rescheduling your FxMyRide appointment",
    "body": "Hi {{customer_name}},\n\nWe need to discuss a new time for your {{job_title}} appointment. We apologize for the inconvenience.\n\nPlease reply with a few times that work for you, and we'll confirm availability.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-014",
    "name": "Customer Reschedule Confirmation",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, your FxMyRide {{job_title}} appointment has been updated to {{appointment_date}} at {{appointment_time}}. Location: {{service_location}}."
  },
  {
    "id": "fx-default-015",
    "name": "Service Started",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, we've started work on your {{job_title}}. We'll update you when the service is complete. — FxMyRide"
  },
  {
    "id": "fx-default-016",
    "name": "Additional Work Approval",
    "channel": "email",
    "subject": "Approval requested for additional vehicle work",
    "body": "Hi {{customer_name}},\n\nDuring your {{job_title}} service, we identified an item that may require additional work. We will explain the issue and provide a price before proceeding.\n\nPlease reply to discuss the recommendation. We will not treat this message as authorization.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-017",
    "name": "Service Completed",
    "channel": "email",
    "subject": "Your FxMyRide service is complete",
    "body": "Hi {{customer_name}},\n\nYour {{job_title}} service has been completed.\n\nThank you for choosing FxMyRide. If you have questions about the work, please reply to this message.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-018",
    "name": "Service Completed",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, your {{job_title}} service is complete. Thanks for choosing FxMyRide! Reply if you have any questions."
  },
  {
    "id": "fx-default-019",
    "name": "Invoice Ready",
    "channel": "email",
    "subject": "Your FxMyRide invoice {{invoice_number}}",
    "body": "Hi {{customer_name}},\n\nYour invoice {{invoice_number}} for {{job_title}} is ready.\n\nInvoice total: {{invoice_total}}\nOutstanding balance: {{invoice_balance}}\n\nPlease review the attached invoice and contact us if you have any questions.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-020",
    "name": "Invoice Ready",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, your FxMyRide invoice {{invoice_number}} is ready. Total: {{invoice_total}}. Reply if you'd like a copy or have questions."
  },
  {
    "id": "fx-default-021",
    "name": "Payment Reminder",
    "channel": "email",
    "subject": "Payment reminder for invoice {{invoice_number}}",
    "body": "Hi {{customer_name}},\n\nThis is a friendly reminder that invoice {{invoice_number}} has an outstanding balance of {{invoice_balance}}.\n\nIf you've already paid, thank you and please disregard this reminder. Reply if you need assistance.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-022",
    "name": "Payment Reminder",
    "channel": "sms",
    "subject": "",
    "body": "FxMyRide: Hi {{customer_name}}, invoice {{invoice_number}} shows {{invoice_balance}} outstanding. If you've already paid, please disregard. Thank you."
  },
  {
    "id": "fx-default-023",
    "name": "Payment Received",
    "channel": "email",
    "subject": "Payment received — thank you",
    "body": "Hi {{customer_name}},\n\nThank you. We've recorded your payment toward invoice {{invoice_number}}.\n\nCurrent outstanding balance: {{invoice_balance}}\n\nWe appreciate your business.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-024",
    "name": "Post-service Check-in",
    "channel": "email",
    "subject": "How is everything after your FxMyRide service?",
    "body": "Hi {{customer_name}},\n\nWe're checking in after your {{job_title}} service. Is everything working as expected?\n\nIf you have any questions or concerns, please reply and we'll be happy to help.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-025",
    "name": "Review Request",
    "channel": "email",
    "subject": "How was your FxMyRide experience?",
    "body": "Hi {{customer_name}},\n\nThank you for choosing FxMyRide for {{job_title}}. We'd love to hear about your experience.\n\nIf you have feedback, simply reply to this email. Your comments help us improve.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-026",
    "name": "Missed Appointment Follow-up",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, we weren't able to complete your scheduled {{job_title}} appointment. Please reply if you'd like to arrange another time. — FxMyRide"
  },
  {
    "id": "fx-default-027",
    "name": "Weather or Safety Delay",
    "channel": "email",
    "subject": "Update about your FxMyRide appointment",
    "body": "Hi {{customer_name}},\n\nWeather or site conditions may affect our ability to safely complete {{job_title}} at {{service_location}}.\n\nWe will contact you to confirm whether the appointment can proceed or needs to be rescheduled. Thank you for understanding.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-028",
    "name": "Seasonal Tire Change Reminder",
    "channel": "email",
    "subject": "Time to plan your seasonal tire change?",
    "body": "Hi {{customer_name}},\n\nIf you're planning a seasonal tire change for your {{vehicle}}, FxMyRide can help you arrange mobile service at a convenient location.\n\nReply to ask about availability and pricing.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-029",
    "name": "Fleet or Group Service Inquiry",
    "channel": "email",
    "subject": "FxMyRide group service inquiry",
    "body": "Hi {{customer_name}},\n\nThanks for your interest in group or fleet service. Please share the number of vehicles, their types, preferred dates, and service location so we can review your requirements.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-030",
    "name": "Customer Support Follow-up",
    "channel": "email",
    "subject": "Following up on your FxMyRide concern",
    "body": "Hi {{customer_name}},\n\nWe're following up regarding your recent concern about {{job_title}}. Thank you for bringing it to our attention.\n\nPlease reply with any additional details. Our team will review the information and discuss next steps.\n\nFxMyRide Team"
  },
  {
    "id": "fx-default-031",
    "name": "Thank You",
    "channel": "sms",
    "subject": "",
    "body": "Hi {{customer_name}}, thank you for choosing FxMyRide! We appreciate your support and look forward to helping again."
  }
];
