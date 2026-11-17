# 开包页卡牌资料回退

`card-catalog.json` 是 2026-11-16 从项目公开接口 `https://yifeeeeei.github.io/ArcaneImages/output/all_card_infos.json` 提取的最小资料，仅保留卡号、名称和卡图路径。卡图继续从 ArcaneImages 加载。

页面优先读取远端最新资料；远端加载失败或超过 5 秒时，使用此快照。更新快照时保留以上三个字段，勿修改卡号和抽取权重。
