---
name: running-evals
description: Dùng khi chạy hoặc chỉnh sửa A/B evaluation cho skill trong repo tails-engine — nêu mục tiêu >90%, giới hạn 10 lần chạy và vị trí lưu kết quả, workspace.
---

## Evals (A/B)

- Mục tiêu: tổng treatment đạt **> 90%** và cao hơn baseline (mỗi case có thể `improved`/`neutral`, nhưng tổng thể phải chứng minh skill hiệu quả hơn). Nếu chưa đạt, chỉ sửa skill **giữa các lần chạy**; tối đa 10 lần, lần thứ 11 dừng và báo cáo.
- Ghi kết quả và workspace giữ lại vào `/tmp/tails-eval-<skill>/`; không commit artifact eval.
