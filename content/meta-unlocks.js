// 内容数据：跨局永久解锁目录（道痕消费）
// 修改后请运行 node scripts/validate-content.mjs 校验
globalThis.CONTENT = globalThis.CONTENT || {};

globalThis.CONTENT.metaUnlocks = {
  shadowNeedle: { id: "shadowNeedle", name: "影钉蛊·开局候选", type: "新蛊虫", cost: 4, description: "下一局开局获得影钉蛊，增加侦查与撤退路线。" },
  frostThread: { id: "frostThread", name: "寒丝蛊·开局候选", type: "新蛊虫", cost: 5, description: "下一局开局获得寒丝蛊，增加冰道与危险预警路线。" },
  bloodShadowDungeon: { id: "bloodShadowDungeon", name: "血影古战场", type: "新副本", cost: 8, description: "在第一卷副本地图中开启第四条高危探索路线。" },
  daoSeed: { id: "daoSeed", name: "道痕初积", type: "开局道痕", cost: 6, description: "下一局开局获得少量洞察与空窍稳定度。" },
  openingSupply: { id: "openingSupply", name: "遗产物资箱", type: "开局资源", cost: 5, description: "下一局开局获得少量元石与蛊材。" },
  fangzhengToken: { id: "fangzhengToken", name: "方正旧盟·开局线索", type: "角色专属", cost: 7, role: "fangyuan", description: "方源开局时获得古月方正的旧盟线索，提前开放一次人道回访。" },
  iceDeadline: { id: "iceDeadline", name: "冰魄期限·开局线索", type: "角色专属", cost: 7, role: "bainingbing", description: "白凝冰开局时获得十绝体期限线索，减少一次试探成本。" },
  merchantLedger: { id: "merchantLedger", name: "商路旧账·开局线索", type: "角色专属", cost: 7, role: "shangxinci", description: "商心慈开局时获得一份旧账，提前开放商队交易与救援回访。" }
};
