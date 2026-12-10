export function todayLocalKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const TRIP_TEMPLATES = {
  vt1: {
    templateKey: "vt1",
    title: "Vũng Tàu – Một ngày khám phá",
    startDate: todayLocalKey(),
    durationDays: 1,
    origin: "Thủ Dầu Một, Bình Dương",
    destination: "Vũng Tàu",
    transport: "Xe máy",
    membersCount: 2,
    timeWindow: "02:00 – ~22:00",
    budgetMin: 750000,
    budgetMax: 850000,
    goal: "Khởi hành sớm từ Thủ Dầu Một, đón bình minh Mũi Nghinh Phong, ăn sáng bánh khọt, tham quan hải đăng & điểm chiều, ăn hải sản và giữ nhịp nghỉ ngơi hợp lý.",
    visibility: "private",
    isArchived: false,
    coverImage: { url: "", pathname: "", sourceName: "Chưa tải ảnh cover" },
    memberIds: ["local-owner"],
    membersMap: { "local-owner": "owner" },
    membersMeta: [{ uid: "local-owner", displayName: "Chủ chuyến đi", email: "", role: "owner" }],
    activities: [
      {
        id: "vt-1",
        time: "02:00",
        endTime: "05:15",
        title: "Xuất phát từ Thủ Dầu Một đi Vũng Tàu",
        locationName: "Thủ Dầu Một, Bình Dương",
        mapsQuery: "Thủ Dầu Một Bình Dương đi Vũng Tàu",
        notes: "Kiểm tra phanh, lốp, đèn xe và áo khoác trước khi chạy đêm.",
        needsConfirm: false,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt1-opt-1",
        options: [
          {
            id: "vt1-opt-1",
            name: "Lộ trình QL13 / cao tốc / hướng Bà Rịa – Vũng Tàu",
            address: "Thủ Dầu Một → Vũng Tàu (Cần xác nhận tuyến đường cụ thể)",
            priceRef: "Tiền xăng xe máy (Cần xác nhận)",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-2",
        time: "05:30",
        endTime: "06:20",
        title: "Đón bình minh Mũi Nghinh Phong",
        locationName: "Mũi Nghinh Phong, Vũng Tàu",
        mapsQuery: "Mũi Nghinh Phong Vũng Tàu",
        notes: "Chú ý gió biển và an toàn ven vách đá.",
        needsConfirm: false,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt2-opt-1",
        options: [
          {
            id: "vt2-opt-1",
            name: "Mũi Nghinh Phong",
            address: "01 Hạ Long, Phường 2, Vũng Tàu",
            priceRef: "Cần xác nhận phí tham quan/gửi xe nếu có",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-3",
        time: "06:30",
        endTime: "07:20",
        title: "Ăn sáng bánh khọt",
        locationName: "Bánh khọt Hiệp",
        mapsQuery: "Bánh khọt Hiệp 62 Lê Lợi Vũng Tàu",
        notes: "Giữ ghi chú này khi đổi quán thay thế. Gốc Cây Xoài cần xác nhận địa chỉ chính xác.",
        needsConfirm: false,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt3-opt-1",
        options: [
          {
            id: "vt3-opt-1",
            name: "Bánh khọt Hiệp",
            address: "62 Lê Lợi, Vũng Tàu",
            priceRef: "Cần xác nhận giá phần",
            needsConfirm: false
          },
          {
            id: "vt3-opt-2",
            name: "Bánh khọt Cây Đa",
            address: "21 Lý Thường Kiệt, Vũng Tàu",
            priceRef: "Cần xác nhận giá phần",
            needsConfirm: false
          },
          {
            id: "vt3-opt-3",
            name: "Bánh khọt Gốc Cây Xoài",
            address: "Cần xác nhận địa chỉ",
            priceRef: "Cần xác nhận giá phần",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-4",
        time: "07:45",
        endTime: "09:15",
        title: "Ngọn Hải Đăng Vũng Tàu",
        locationName: "Ngọn Hải Đăng Vũng Tàu",
        mapsQuery: "Ngọn Hải Đăng Vũng Tàu",
        notes: "Đường dốc lên hải đăng đi chậm, giữ khoảng cách.",
        needsConfirm: false,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt4-opt-1",
        options: [
          {
            id: "vt4-opt-1",
            name: "Ngọn Hải Đăng Vũng Tàu",
            address: "Núi Nhỏ, Phường 2, Vũng Tàu",
            priceRef: "Cần xác nhận giờ mở cửa & gửi xe",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-5",
        time: "10:30",
        endTime: "11:30",
        title: "Ăn trưa hủ tiếu mực",
        locationName: "Hủ tiếu mực Ông Già Cali",
        mapsQuery: "Hủ tiếu mực Ông Già Cali Vũng Tàu",
        notes: "Có thể đổi sang quán hủ tiếu mực khác nếu đông.",
        needsConfirm: false,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt5-opt-1",
        options: [
          {
            id: "vt5-opt-1",
            name: "Hủ tiếu mực Ông Già Cali",
            address: "113 Hoàng Hoa Thám, Vũng Tàu",
            priceRef: "Cần xác nhận giá tô",
            needsConfirm: false
          },
          {
            id: "vt5-opt-2",
            name: "Hủ tiếu mực lựa chọn khác",
            address: "Cần xác nhận địa chỉ",
            priceRef: "Cần xác nhận giá tô",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-6",
        time: "12:00",
        endTime: "14:00",
        title: "Nghỉ trưa tránh nắng",
        locationName: "Điểm nghỉ trưa (Cần xác nhận)",
        mapsQuery: "Quán cà phê máy lạnh hoặc chỗ nghỉ trưa Vũng Tàu",
        notes: "Nghỉ ngơi hồi sức giữa ngày, kiểm tra lịch mở cửa chỗ nghỉ.",
        needsConfirm: true,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt6-opt-1",
        options: [
          {
            id: "vt6-opt-1",
            name: "Quán nghỉ trưa phương án 1",
            address: "Cần xác nhận địa chỉ & điều kiện nghỉ",
            priceRef: "Cần xác nhận",
            needsConfirm: true
          },
          {
            id: "vt6-opt-2",
            name: "Quán nghỉ trưa phương án 2",
            address: "Cần xác nhận địa chỉ & điều kiện nghỉ",
            priceRef: "Cần xác nhận",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-7",
        time: "14:15",
        endTime: "15:30",
        title: "DESTINY (Khung chiều)",
        locationName: "DESTINY Vũng Tàu",
        mapsQuery: "DESTINY Vũng Tàu",
        notes: "Đặt ở khung chiều; xác nhận khung giờ hoạt động và phụ thu/đồ uống trước khi vào.",
        needsConfirm: true,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt7-opt-1",
        options: [
          {
            id: "vt7-opt-1",
            name: "DESTINY",
            address: "Cần xác nhận địa chỉ & giờ mở cửa",
            priceRef: "Cần xác nhận",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-8",
        time: "15:45",
        endTime: "16:30",
        title: "Kem dừa Côn Đảo & dạo Bãi Trước",
        locationName: "Kem dừa Côn Đảo / Bãi Trước",
        mapsQuery: "Kem dừa Côn Đảo Bãi Trước Vũng Tàu",
        notes: "Thư giãn nhẹ trước bữa tối.",
        needsConfirm: true,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt8-opt-1",
        options: [
          {
            id: "vt8-opt-1",
            name: "Kem dừa Côn Đảo",
            address: "Khu vực Bãi Trước, Vũng Tàu (Cần xác nhận địa chỉ)",
            priceRef: "Cần xác nhận giá",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-9",
        time: "17:00",
        endTime: "18:30",
        title: "Ăn hải sản tối",
        locationName: "Quán Ốc Hải Sản Sương",
        mapsQuery: "Quán Ốc Hải Sản Sương 281 Trương Công Định Vũng Tàu",
        notes: "Hỏi giá theo kg / giá từng món trước khi gọi để tránh phát sinh ngoài dự kiến.",
        needsConfirm: false,
        pricePerKgWarning: true,
        done: false,
        selectedOptionId: "vt9-opt-1",
        options: [
          {
            id: "vt9-opt-1",
            name: "Quán Ốc Hải Sản Sương",
            address: "281 Trương Công Định, Vũng Tàu",
            priceRef: "Tính theo món / kg — hỏi giá trước khi gọi",
            needsConfirm: false
          },
          {
            id: "vt9-opt-2",
            name: "Quán hải sản thay thế",
            address: "Cần xác nhận địa chỉ",
            priceRef: "Tính theo món / kg — hỏi giá trước khi gọi",
            needsConfirm: true
          }
        ]
      },
      {
        id: "vt-10",
        time: "18:45",
        endTime: "19:30",
        title: "Ăn tàu hủ nóng & chuẩn bị về",
        locationName: "Tàu hủ nóng Vũng Tàu",
        mapsQuery: "Tàu hủ nóng Vũng Tàu",
        notes: "Nạp nhẹ trước chặng về; kiểm tra sức khỏe và đèn xe trước khi xuất phát về Thủ Dầu Một.",
        needsConfirm: true,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "vt10-opt-1",
        options: [
          {
            id: "vt10-opt-1",
            name: "Tàu hủ nóng",
            address: "Cần xác nhận địa chỉ",
            priceRef: "Cần xác nhận giá",
            needsConfirm: true
          }
        ]
      }
    ],
    expenses: [
      { id: "e-1", title: "Xăng xe & gửi xe ước tính", amount: 190000, payer: "Thành viên 1", category: "Di chuyển" }
    ],
    checklist: [
      { id: "c-1", group: "Giấy tờ & Xe", label: "CCCD, bằng lái, cà vẹt xe, bảo hiểm xe", checked: false },
      { id: "c-2", group: "An toàn", label: "Áo khoác, kính mát, kem chống nắng, nước uống", checked: false },
      { id: "c-3", group: "Cần xác nhận", label: "Kiểm tra lại địa chỉ Gốc Cây Xoài, giờ mở cửa DESTINY & chỗ nghỉ trưa", checked: false }
    ],
    notes: "Nhớ hỏi giá hải sản theo kg trước khi gọi món và giữ nhịp nghỉ hợp lý."
  },

  dl3: {
    templateKey: "dl3",
    title: "Đà Lạt 3 ngày (Khung mẫu)",
    startDate: todayLocalKey(),
    durationDays: 3,
    origin: "Thủ Dầu Một, Bình Dương",
    destination: "Đà Lạt, Lâm Đồng",
    transport: "Xe khách / Ô tô",
    membersCount: 2,
    timeWindow: "3 ngày 2 đêm",
    budgetMin: 3500000,
    budgetMax: 5000000,
    goal: "Khung lịch trình 3 ngày 2 đêm tại Đà Lạt, ưu tiên giữ ấm sáng tối và kiểm chứng lịch mở cửa/giá vé trước khi đi.",
    visibility: "private",
    isArchived: false,
    coverImage: { url: "", pathname: "", sourceName: "Chưa tải ảnh cover" },
    memberIds: ["local-owner"],
    membersMap: { "local-owner": "owner" },
    membersMeta: [{ uid: "local-owner", displayName: "Chủ chuyến đi", email: "", role: "owner" }],
    activities: [
      {
        id: "dl-1",
        time: "05:30",
        endTime: "08:00",
        title: "Săn mây & ăn sáng (Cần xác nhận)",
        locationName: "Đà Lạt",
        mapsQuery: "Đà Lạt Lâm Đồng",
        notes: "Cần xác nhận thời tiết, đường đi đèo/dốc và trang phục giữ ấm.",
        needsConfirm: true,
        pricePerKgWarning: false,
        done: false,
        selectedOptionId: "dl1-opt-1",
        options: [
          {
            id: "dl1-opt-1",
            name: "Điểm săn mây (Cần xác nhận)",
            address: "Cần xác nhận địa chỉ cụ thể",
            priceRef: "Cần xác nhận",
            needsConfirm: true
          }
        ]
      }
    ],
    expenses: [],
    checklist: [
      { id: "dlc-1", group: "Trang phục", label: "Áo ấm dày, khăn choàng, giày bám đường tốt", checked: false }
    ],
    notes: "Cần xác nhận giá phòng, phương tiện di chuyển và dự báo thời tiết trước chuyến đi."
  },

  pqw: {
    templateKey: "pqw",
    title: "Phú Quốc cuối tuần (Khung mẫu)",
    startDate: todayLocalKey(),
    durationDays: 3,
    origin: "TP. Hồ Chí Minh",
    destination: "Phú Quốc, Kiên Giang",
    transport: "Máy bay / Tàu + Xe",
    membersCount: 2,
    timeWindow: "Cuối tuần (3 ngày)",
    budgetMin: 5500000,
    budgetMax: 7500000,
    goal: "Khung chuyến đi cuối tuần tại Phú Quốc, theo dõi thời tiết biển và xác nhận lịch trình thực tế.",
    visibility: "private",
    isArchived: false,
    coverImage: { url: "", pathname: "", sourceName: "Chưa tải ảnh cover" },
    memberIds: ["local-owner"],
    membersMap: { "local-owner": "owner" },
    membersMeta: [{ uid: "local-owner", displayName: "Chủ chuyến đi", email: "", role: "owner" }],
    activities: [
      {
        id: "pq-1",
        time: "09:00",
        endTime: "16:00",
        title: "Tham quan ven biển / đảo (Cần xác nhận)",
        locationName: "Phú Quốc",
        mapsQuery: "Phú Quốc Kiên Giang",
        notes: "Theo dõi thời tiết biển; không tắm biển khi sóng lớn hoặc thiếu cảnh báo an toàn.",
        needsConfirm: true,
        pricePerKgWarning: true,
        done: false,
        selectedOptionId: "pq1-opt-1",
        options: [
          {
            id: "pq1-opt-1",
            name: "Lịch trình biển đảo (Cần xác nhận)",
            address: "Cần xác nhận điểm & giờ tàu",
            priceRef: "Cần xác nhận (hỏi giá hải sản theo kg)",
            needsConfirm: true
          }
        ]
      }
    ],
    expenses: [],
    checklist: [
      { id: "pqc-1", group: "Giấy tờ", label: "Giấy tờ tùy thân hợp lệ & xác nhận đặt vé/phòng", checked: false }
    ],
    notes: "Cần xác nhận giờ bay/tàu và điều kiện thời tiết biển trước khi chốt."
  }
};

export function cloneTemplate(templateKey, startDateOverride = null) {
  const src = TRIP_TEMPLATES[templateKey] || TRIP_TEMPLATES.vt1;
  const copy = JSON.parse(JSON.stringify(src));
  copy.id = `trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (startDateOverride && /^\d{4}-\d{2}-\d{2}$/.test(startDateOverride)) {
    copy.startDate = startDateOverride;
  }
  copy.updatedAt = new Date().toISOString();
  return copy;
}
