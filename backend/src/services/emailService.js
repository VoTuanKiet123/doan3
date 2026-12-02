const nodemailer = require("nodemailer");

const createTransporter = () => {
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
};

const sendOtpEmail = async ({ to, name, otp }) => {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    throw new Error("Chưa cấu hình GMAIL_USER hoặc GMAIL_APP_PASSWORD trong .env");
  }

  const transporter = createTransporter();

  await transporter.sendMail({
    from: `"BadmintonHub" <${process.env.GMAIL_USER}>`,
    to,
    subject: `[BadmintonHub] Mã OTP đặt lại mật khẩu: ${otp}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 18px;">
          <h2 style="color: #0b7f47; margin: 0; font-size: 22px;">BadmintonHub</h2>
          <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Hệ thống đặt sân cầu lông trực tuyến</p>
        </div>

        <p style="color: #1e293b; font-size: 14px; line-height: 1.6;">
          Xin chào <strong>${name || "bạn"}</strong>,
        </p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản BadmintonHub. Vui lòng nhập mã OTP 6 số dưới đây:
        </p>

        <div style="margin: 22px 0; padding: 16px; background: #ecfdf5; border: 1px dashed #10b981; border-radius: 12px; text-align: center;">
          <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0b7f47;">
            ${otp}
          </span>
        </div>

        <p style="color: #475569; font-size: 13px; line-height: 1.5;">
          • Mã có hiệu lực trong <strong>5 phút</strong>.<br/>
          • Không chia sẻ mã này cho bất kỳ ai.<br/>
          • Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.
        </p>
      </div>
    `,
  });
};

const sendBookingTicketEmail = async ({
  to,
  customerName,
  courtName,
  date,
  startTime,
  endTime,
  totalPrice,
  walletUsed = 0,
  checkInCode,
}) => {
  if (!to || !process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    return;
  }

  const transporter = createTransporter();
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
    checkInCode
  )}`;
  const formattedTotal = Number(totalPrice || 0).toLocaleString("vi-VN");
  const formattedWallet = Number(walletUsed || 0).toLocaleString("vi-VN");

  await transporter.sendMail({
    from: `"BadmintonHub" <${process.env.GMAIL_USER}>`,
    to,
    subject: `[BadmintonHub] Xác nhận đặt sân thành công - Mã vé ${checkInCode}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff;">
        <div style="text-align: center; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0;">
          <h2 style="color: #0b7f47; margin: 0; font-size: 22px;">BadmintonHub</h2>
          <p style="color: #10b981; font-weight: 700; font-size: 14px; margin: 6px 0 0;">
            Thanh toán thành công — Vé Check-in của bạn
          </p>
        </div>

        <p style="color: #1e293b; font-size: 14px; margin-top: 18px;">
          Xin chào <strong>${customerName || "Quý khách"}</strong>,
        </p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          Lịch đặt sân của bạn đã được xác nhận. Vui lòng xuất trình mã QR hoặc mã vé bên dưới tại quầy để check-in:
        </p>

        <div style="margin: 18px 0; padding: 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; text-align: center;">
          <img src="${qrUrl}" alt="QR Check-in ${checkInCode}" width="180" height="180" style="display: block; margin: 0 auto 12px; border-radius: 8px;" />
          <div style="font-size: 12px; color: #64748b; text-transform: uppercase;">Mã vé Check-in</div>
          <div style="font-size: 24px; font-weight: 800; letter-spacing: 3px; color: #0b7f47; margin-top: 4px;">
            ${checkInCode}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #334155;">
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">Sân cầu lông</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: 700;">${courtName || "Sân BadmintonHub"}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">Ngày chơi</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: 700;">${date}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">Khung giờ</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: 700;">${startTime} - ${endTime}</td>
          </tr>
          ${
            walletUsed > 0
              ? `<tr>
                  <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">Đã trừ Ví BadmintonHub</td>
                  <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: 700;">${formattedWallet}đ</td>
                </tr>`
              : ""
          }
          <tr>
            <td style="padding: 10px 0 0; color: #0f172a; font-weight: 700;">Tổng tiền sân</td>
            <td style="padding: 10px 0 0; text-align: right; font-weight: 800; color: #0b7f47; font-size: 16px;">${formattedTotal}đ</td>
          </tr>
        </table>

        <p style="color: #64748b; font-size: 12px; margin-top: 20px; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 12px;">
          • Vui lòng đến trước giờ chơi 10 phút để làm thủ tục nhận sân.<br/>
          • Chính sách hủy: Trước ≥24h hoàn 100% vào Ví, trước 2–24h hoàn 50% vào Ví (tối đa 3 lượt/tháng).
        </p>
      </div>
    `,
  });
};

module.exports = { sendOtpEmail, sendBookingTicketEmail };