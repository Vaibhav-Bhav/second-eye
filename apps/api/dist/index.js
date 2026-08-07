"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const env_1 = require("./config/env");
const app_1 = require("./app");
const app = (0, app_1.createApp)();
app.listen(Number(env_1.env.PORT), () => {
    console.log(`SecondEye OMS API listening on port ${env_1.env.PORT} [${env_1.env.NODE_ENV}]`);
});
