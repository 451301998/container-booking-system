# 货柜预约系统

## 当前代码结构与验证

- `app-v2.js`：现有页面、业务交互和云端同步入口。
- `account-policy.js`：账号角色、仓库范围及提交参数的纯逻辑，供页面和测试复用。
- `sync-policy.js`：同步重试及冲突合并策略。
- `PERMISSION_DESIGN.md`：细粒度权限的设计稿；动作权限开关尚未启用。

本仓库为静态前端。可用 `node --check app-v2.js` 和 `node --test *.test.cjs` 执行不接触正式数据的检查。后续逐步从 `app-v2.js` 提取独立模块时，应保持云端接口与业务状态规则不变。

#### 介绍
货柜预约、Slot 配置、运营审核与仓库作业管理系统的网页前端。

#### 软件架构
软件架构说明


#### 安装教程

1.  xxxx
2.  xxxx
3.  xxxx

#### 使用说明

1.  xxxx
2.  xxxx
3.  xxxx

#### 参与贡献

1.  Fork 本仓库
2.  新建 Feat_xxx 分支
3.  提交代码
4.  新建 Pull Request


#### 特技

1.  使用 Readme\_XXX.md 来支持不同的语言，例如 Readme\_en.md, Readme\_zh.md
2.  Gitee 官方博客 [blog.gitee.com](https://blog.gitee.com)
3.  你可以 [https://gitee.com/explore](https://gitee.com/explore) 这个地址来了解 Gitee 上的优秀开源项目
4.  [GVP](https://gitee.com/gvp) 全称是 Gitee 最有价值开源项目，是综合评定出的优秀开源项目
5.  Gitee 官方提供的使用手册 [https://gitee.com/help](https://gitee.com/help)
6.  Gitee 封面人物是一档用来展示 Gitee 会员风采的栏目 [https://gitee.com/gitee-stars/](https://gitee.com/gitee-stars/)
