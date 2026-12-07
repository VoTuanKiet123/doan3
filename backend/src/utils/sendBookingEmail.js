const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

async function sendBookingConfirmationEmail(booking) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return;

  const toEmail = booking.user?.email;
  if (!toEmail) return;

  const customerName = booking.user?.name || "Quý khách";
  const courtName = booking.court?.name || "Sân cầu lông";
  const checkInCode =
    booking.checkInCode || `BHUB-${String(booking._id).slice(-6).toUpperCase()}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(
    checkInCode,
  )}`;
  const totalFormatted = Number(booking.totalPrice || 0).toLocaleString("vi-VN");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0D9D57, #0a7a42); padding: 20px; color: #fff; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">BadmintonHub — Xác nhận đặt sân</h2>
        <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.9;">Thanh toán VietQR thành công</p>
      </div>
      <div style="padding: 20px; color: #1e293b; font-size: 14px; line-height: 1.6;">
        <p style="margin-top: 0;">Chào <strong>${customerName}</strong>,</p>
        <p>Hệ thống đã nhận được khoản thanh toán cho lịch đặt sân của bạn. Thông tin chi tiết:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 14px 0; background: #f8fafc; border-radius: 8px;">
          <tr><td style="padding: 8px 12px; color: #64748b;">Sân:</td><td style="padding: 8px 12px; font-weight: 700; text-align: right;">${courtName}</td></tr>
          <tr><td style="padding: 8px 12px; color: #64748b;">Ngày chơi:</td><td style="padding: 8px 12px; font-weight: 700; text-align: right;">${booking.date}</td></tr>
          <tr><td style="padding: 8px 12px; color: #64748b;">Khung giờ:</td><td style="padding: 8px 12px; font-weight: 700; text-align: right;">${booking.startTime} – ${booking.endTime}</td></tr>
          <tr><td style="padding: 8px 12px; color: #64748b;">Tổng thanh toán:</td><td style="padding: 8px 12px; font-weight: 800; color: #0D9D57; text-align: right;">${totalFormatted}đ</td></tr>
        </table>
        <div style="text-align: center; margin: 20px 0;">
          <p style="font-weight: 700; margin-bottom: 10px;">Đưa mã QR này cho lễ tân quét khi nhận sân:</p>
          <img src="${qrUrl}" alt="QR Check-in ${checkInCode}" style="width: 200px; height: 200px; border: 2px solid #d1fae5; border-radius: 12px; padding: 8px;" />
          <div style="margin-top: 10px;">
            <span style="display: inline-block; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 6px 16px; border-radius: 999px; font-weight: 800; letter-spacing: 1px;">
              ${checkInCode}
            </span>
          </div>
        </div>
        <p style="font-size: 12px; color: #64748b; text-align: center; margin-bottom: 0;">
          Lưu ý: Mỗi mã QR chỉ có hiệu lực check-in 1 lần duy nhất.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"BadmintonHub" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: `[BadmintonHub] Vé QR Check-in sân ${courtName} (${booking.date})`,
    html,
  });

  console.log(`[Email] ✅ Đã gửi vé QR ${checkInCode} tới ${toEmail}`);
}

module.exports = { sendBookingConfirmationEmail };