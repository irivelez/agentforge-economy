"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOLS_ID = exports.VALIDATION_ID = exports.REPUTATION_ID = exports.IDENTITY_ID = void 0;
__exportStar(require("./plugin"), exports);
var identity_1 = require("./generated/identity");
Object.defineProperty(exports, "IDENTITY_ID", { enumerable: true, get: function () { return identity_1.MPL_AGENT_IDENTITY_PROGRAM_ID; } });
var reputation_1 = require("./generated/reputation");
Object.defineProperty(exports, "REPUTATION_ID", { enumerable: true, get: function () { return reputation_1.MPL_AGENT_REPUTATION_PROGRAM_ID; } });
var validation_1 = require("./generated/validation");
Object.defineProperty(exports, "VALIDATION_ID", { enumerable: true, get: function () { return validation_1.MPL_AGENT_VALIDATION_PROGRAM_ID; } });
var tools_1 = require("./generated/tools");
Object.defineProperty(exports, "TOOLS_ID", { enumerable: true, get: function () { return tools_1.MPL_AGENT_TOOLS_PROGRAM_ID; } });
//# sourceMappingURL=index.js.map