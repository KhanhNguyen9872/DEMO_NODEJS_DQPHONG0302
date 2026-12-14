// 3 hàm chuẩn hóa đầu ra respond gởi dữ liệu
exports.ok = (res, data) =>
    res.status(200).json({success: true, data: data});

exports.created = (res, data) =>
    res.status(201).json({success: true, data: data});

exports.fail = (res, status, message, errors) =>
    res.status(status).json({ success: false, message, ...(errors && { errors }) });
