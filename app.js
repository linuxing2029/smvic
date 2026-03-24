// 初始化默认数据
const defaultVehicles = ['OTMB3-03','OTMB3-04','OTMB3-05','OTMB3-06','OTMB3-07','OTMB3-08','OTMB3-09','OTMB3-10','OTMB3-11','OTMB3-12','OTMB3-13','OTMB3-14','OTMB3-16','OTMB3-17','OTMB3-18','OTMB3-19','OTMB3-20','OTMB3-21','OTMB3-22','OTMB3-24','OTMB3-25','OTMB3-26','OTMB3-27','OTMB3-28','OTMB3-29','OTMB3-30','OTMB3-31','OTMB3-32','OTMB3-33','VFF-81','VFF-84','VFF-89'];
const defaultEngineers = ['张工', '李工', '王工', '赵工', '刘工'];

// 默认场景配置（使用Tab分隔，与Excel复制粘贴一致）
const defaultScenarioConfig = `行车功能	行车功能（纵向控制）	TJA启停-跟车停止	跟停小于2米	跟停超过2米	
行车功能	行车功能（纵向控制）	TJA启停-自动绿灯启动	响应时间小于1秒	响应时间大于1秒	
行车功能	行车功能（纵向控制）	TJA启停-自动跟车启动	响应时间小于1秒	响应时间大于1秒	
行车功能	靠边停车/起步能力	路边停车	成功停车	停车失败	
行车功能	靠边停车/起步能力	路边起步	成功起步	起步失败	
行车功能	行车功能（横向控制）	变道-自动变道/不打转向灯变道	自动变道成功	自动变道失败	
行车功能	行车功能（横向控制）	变道-拨杆变道/打转向灯变道	拨杆变道成功	拨杆变道失败	
行车功能	行车功能（横向控制）	路口通行	路口通行成功	待行区错误	调头错误
行车功能	行车功能（横纵向协调）	环岛通行	（请填写评分）	（请填写评分）	
行车功能	行车功能（横向控制）	隧道通行	成功通行	压车道线/偏离中心≥35cm	速度未按预设
导航辅助驾驶	导航辅助驾驶（NOA/NCA）	匝道进出	成功进出	进出失败	
导航辅助驾驶	导航辅助驾驶（NOA/NCA）	P2P闸机进出	成功进出	进出失败	
导航辅助驾驶	导航辅助驾驶（NOA/NCA）	变道模式评价	（请填写评分）	（请填写评分）	
导航辅助驾驶	导航辅助驾驶（NOA/NCA）	占道场景处理	识别障碍完成绕行	通行失败	
主动安全功能	开门预警 (DOW)	DOW漏报/误报	正常	漏报	误报
主动安全功能	盲区监测预警 (BSD)	BSD漏报/误报	正常	漏报	误报
主动安全功能	RCTA-后向横穿碰撞预警	RCTA误/漏触发	正常	漏报	误报
主动安全功能	主动安全功能	TSR准确性	驶过交通标识打点	识别错误	漏识别
感知与识别功能	脱手检测性能	＞25km/h脱手检测	检测成功	检测错误	漏识别
感知与识别功能	脱手检测性能	≤25km/h脱手检测	检测成功	检测错误	漏识别`;

// 解析场景配置（支持多种分隔符：逗号、制表符、竖线）
function parseScenarioConfig(config) {
    const result = {};
    const buttonsMap = {}; // 保存每个场景的按钮配置 {sceneId: [按钮1, 按钮2]}

    const lines = config.trim().split('\n');
    lines.forEach(line => {
        if (!line.trim()) return;

        // 尝试不同的分隔符：优先制表符(Excel复制)，其次逗号，最后竖线
        let parts;
        if (line.includes('\t')) {
            parts = line.split('\t').map(p => p.trim());
        } else if (line.includes(',')) {
            parts = line.split(',').map(p => p.trim());
        } else if (line.includes('|')) {
            parts = line.split('|').map(p => p.trim());
        } else {
            // 如果都没有，按逗号分割
            parts = line.split(',').map(p => p.trim());
        }

        if (parts.length >= 3) {
            const [l1, l2, l3, ...buttonNames] = parts;
            const sceneId = `${l1}-${l2}-${l3}`;

            if (!result[l1]) {
                result[l1] = {};
            }
            if (!result[l1][l2]) {
                result[l1][l2] = [];
            }
            result[l1][l2].push(l3);

            // 第4列及之后都是按钮名称
            buttonsMap[sceneId] = buttonNames;
        }
    });

    return { scenarios: result, buttonsMap };
}

// 状态管理
let state = {
    vehicles: [],
    engineers: [],
    selectedScenes: [], // [{id, l1, l2, l3, counts: {按钮名: count}}]
    records: [], // [{timestamp, sceneId, scenePath, result, note}]
    isRecording: false,
    currentNoteScene: null,
    basicInfo: null, // 保存基本信息 {date, startTime, vehicle, engineer}
    notes: {}, // 存储每个场景的备注 {sceneId: note}
    lastSaveTime: null, // 最后保存时间
    scenarioConfig: null, // 场景配置（独立存储，分享时保留）
    lastTickTime: {} // 记录每个场景最后打点时间 {sceneId: timestamp}
};

// 全局场景数据（运行时使用）
let testScenarios = {};

// 初始化
function init() {
    loadData();
    initForm();
    renderTabs();
    updateUI();

    // 设置默认日期为今天
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('testDate').value = today;

    // 设置默认开始时间为当前时间
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('startTime').value = `${hours}:${minutes}`;

    // 如果有上次选择的车辆和工程师，自动填充
    if (state.basicInfo) {
        if (state.basicInfo.vehicle) {
            document.getElementById('vehicleSelect').value = state.basicInfo.vehicle;
        }
        if (state.basicInfo.engineer) {
            document.getElementById('engineerSelect').value = state.basicInfo.engineer;
        }
    }

    // 检查是否有未保存的数据
    checkUnsavedData();
}

// 检查未保存的数据
function checkUnsavedData() {
    if (state.lastSaveTime === null && (state.records.length > 0 || Object.keys(state.selectedScenes).length > 0)) {
        document.getElementById('restoreModal').classList.add('active');
    }
}

// 放弃未保存的数据
function discardUnsaved() {
    state.selectedScenes = [];
    state.records = [];
    state.lastSaveTime = null;
    saveData();
    updateSummary();
    document.getElementById('restoreModal').classList.remove('active');
    showToast('已放弃未保存的数据');
}

// 保存未保存的数据
function saveUnsavedData() {
    saveDataNow();
    document.getElementById('restoreModal').classList.remove('active');
}



// 开始新任务
function startNewTask() {
    // 清空所有数据（保留场景配置）
    state.basicInfo = null;
    state.selectedScenes = [];
    state.records = [];
    state.notes = {};
    state.lastSaveTime = null;

    // 保存
    saveData();

    document.getElementById('restoreModal').classList.remove('active');
    showToast('已准备新任务');

    // 更新汇总显示
    updateSummary();
}

// 恢复上次任务
function restoreTask() {
    if (state.basicInfo) {
        // 填充表单
        document.getElementById('testDate').value = state.basicInfo.date || '';
        document.getElementById('startTime').value = state.basicInfo.startTime || '';
        document.getElementById('vehicleSelect').value = state.basicInfo.vehicle || '';
        document.getElementById('engineerSelect').value = state.basicInfo.engineer || '';

        // 自动进入记录界面
        document.getElementById('basicInfoSection').classList.add('hidden');
        document.getElementById('recordingSection').classList.remove('hidden');
        document.getElementById('headerStatus').textContent = `继续记录 - ${state.basicInfo.vehicle} | ${state.basicInfo.engineer}`;
        state.isRecording = true;

        // 重新渲染标签页
        renderTabs();
        if (Object.keys(testScenarios).length > 0) {
            selectTab(Object.keys(testScenarios)[0]);
        }
    }

    document.getElementById('restoreModal').classList.remove('active');
    showToast('任务已恢复');
}

// 安全读取 localStorage（兼容不支持的环境）
function lsGet(key) {
    try { return localStorage.getItem(key); } catch(e) { return null; }
}

// 安全写入 localStorage
function lsSet(key, value) {
    try { localStorage.setItem(key, value); } catch(e) { /* 忽略 */ }
}

// 加载本地数据
function loadData() {
    // 加载场景配置（独立存储）
    let scenarioConfig = defaultScenarioConfig;
    try {
        const configSaved = lsGet('testScenarioConfig');
        if (configSaved) scenarioConfig = configSaved;
    } catch(e) {}
    state.scenarioConfig = scenarioConfig;

    // 解析场景配置
    const parsed = parseScenarioConfig(scenarioConfig);
    testScenarios = parsed.scenarios;
    window.scenarioButtonsMap = parsed.buttonsMap;

    // 加载用户数据
    try {
        const saved = lsGet('testRecordData');
        if (saved) {
            const parsedData = JSON.parse(saved);
            state.vehicles = parsedData.vehicles || [...defaultVehicles];
            state.engineers = parsedData.engineers || [...defaultEngineers];
            state.selectedScenes = parsedData.selectedScenes || [];
            state.records = parsedData.records || [];
            state.basicInfo = parsedData.basicInfo || null;
            state.notes = parsedData.notes || {};
            state.lastSaveTime = parsedData.lastSaveTime || null;
            state.lastTickTime = parsedData.lastTickTime || {};
        } else {
            state.vehicles = [...defaultVehicles];
            state.engineers = [...defaultEngineers];
            state.lastTickTime = {};
        }
    } catch(e) {
        // localStorage 不可用时使用默认值
        state.vehicles = [...defaultVehicles];
        state.engineers = [...defaultEngineers];
        state.lastTickTime = {};
    }

    // 在设置页显示配置
    const cfgEl = document.getElementById('scenarioConfig');
    if (cfgEl) cfgEl.value = scenarioConfig;
}

// 保存数据（自动）
function saveData() {
    lsSet('testRecordData', JSON.stringify({
        vehicles: state.vehicles,
        engineers: state.engineers,
        selectedScenes: state.selectedScenes,
        records: state.records,
        basicInfo: state.basicInfo,
        notes: state.notes,
        lastSaveTime: state.lastSaveTime,
        lastTickTime: state.lastTickTime
    }));
}

// 保存数据（手动）
function saveDataNow() {
    state.lastSaveTime = new Date().getTime();
    saveData();
    showToast('数据已保存');
}

// 保存场景配置
function saveScenarioConfig() {
    const config = document.getElementById('scenarioConfig').value.trim();
    lsSet('testScenarioConfig', config);
    state.scenarioConfig = config;

    // 重新解析场景
    const parsed = parseScenarioConfig(config);
    testScenarios = parsed.scenarios;
    window.scenarioButtonsMap = parsed.buttonsMap;

    // 重新渲染标签页
    renderTabs();
    if (Object.keys(testScenarios).length > 0) {
        selectTab(Object.keys(testScenarios)[0]);
    }

    showToast('场景配置已保存');
}

// 初始化表单
function initForm() {
    const vehicleSelect = document.getElementById('vehicleSelect');
    vehicleSelect.innerHTML = '<option value="">请选择车辆</option>';
    state.vehicles.forEach(v => {
        vehicleSelect.innerHTML += `<option value="${v}">${v}</option>`;
    });

    const engineerSelect = document.getElementById('engineerSelect');
    engineerSelect.innerHTML = '<option value="">请选择工程师</option>';
    state.engineers.forEach(e => {
        engineerSelect.innerHTML += `<option value="${e}">${e}</option>`;
    });
}

// 渲染标签页
function renderTabs() {
    const tabHeader = document.getElementById('tabHeader');
    const l1List = Object.keys(testScenarios);

    tabHeader.innerHTML = '';
    l1List.forEach(l1 => {
        const tab = document.createElement('div');
        tab.className = 'tab-item';
        tab.textContent = l1;
        tab.id = `tab-${l1}`;
        tab.onclick = () => selectTab(l1);
        tabHeader.appendChild(tab);
    });
}

// 选择标签
function selectTab(l1) {
    // 更新标签激活状态
    document.querySelectorAll('.tab-item').forEach(tab => tab.classList.remove('active'));
    const tabElement = document.getElementById(`tab-${l1}`);
    if (tabElement) {
        tabElement.classList.add('active');
    }

    // 渲染标签内容
    renderTabContent(l1);
}

// 渲染标签内容
function renderTabContent(l1) {
    const tabContent = document.getElementById('tabContent');
    const l2List = Object.keys(testScenarios[l1]);

    if (l2List.length === 0) {
        tabContent.innerHTML = '<div class="empty-tabs">暂无测试用例</div>';
        return;
    }

    let html = '';
    l2List.forEach(l2 => {
        const l3List = testScenarios[l1][l2];

        // 计算该二级模块下最大的按钮数量
        let maxButtonCount = 0;
        l3List.forEach(l3 => {
            const sceneId = `${l1}-${l2}-${l3}`;
            const buttons = window.scenarioButtonsMap[sceneId] || ['正常', '异常'];
            const validButtons = buttons.filter(btn => btn && btn.trim() !== '');
            maxButtonCount = Math.max(maxButtonCount, validButtons.length);
        });

        html += `
            <div class="l2-module">
                <div class="l2-title">${l2}</div>
                <table class="test-case-table">
                    <thead>
                        <tr>
                            <th>测试用例</th>
                            <th colspan="${maxButtonCount}">打点区</th>
                            <th>备注</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${l3List.map(l3 => {
                            const sceneId = `${l1}-${l2}-${l3}`;
                            const scene = state.selectedScenes.find(s => s.id === sceneId);
                            const buttons = window.scenarioButtonsMap[sceneId] || ['正常', '异常'];
                            // 确保counts对象存在
                            const counts = (scene && scene.counts) ? scene.counts : {};
                            const note = state.notes[sceneId] || '';

                            return `
                                <tr>
                                    <td class="test-case-name">${l3}</td>
                                    ${renderCounterButtons(sceneId, buttons, counts, maxButtonCount)}
                                    <td>
                                        <input type="text"
                                               class="note-input"
                                               placeholder="先填入备注，点击按钮时一并写入"
                                               value="${note}"
                                               onchange="updateNote('${sceneId}', this.value)"
                                               onkeyup="updateNote('${sceneId}', this.value)">
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    });

    tabContent.innerHTML = html;
}

// 渲染计数按钮
function renderCounterButtons(sceneId, buttons, counts, maxButtonCount = 0) {
    const validButtons = buttons.filter(btn => btn && btn.trim() !== '');
    const html = validButtons.map((btn, index) => {
        const count = counts[btn] || 0;
        // 第1个按钮是"正常"，用绿色；第2、3个按钮都是"异常"，用红色
        const btnClass = index === 0 ? 'counter-btn-table-normal' : 'counter-btn-table-abnormal';

        return `
            <td class="counter-cell">
                <button class="counter-btn-table ${btnClass}"
                        onclick="handleCounter('${sceneId}', '${btn}')">
                    <div>
                        <span class="counter-count-badge">${count}</span>
                        <span class="button-text">${btn}</span>
                    </div>
                </button>
            </td>
        `;
    }).join('');

    // 如果该行按钮数少于最大按钮数，填充空单元格
    if (maxButtonCount > 0 && validButtons.length < maxButtonCount) {
        const emptyCells = Array(maxButtonCount - validButtons.length).fill('<td></td>').join('');
        return html + emptyCells;
    }

    return html;
}

// 更新备注（只在内存中暂存，不自动保存）
function updateNote(sceneId, value) {
    state.notes[sceneId] = value.trim();
    // 不再自动保存，等待打点时嵌入
}

// 处理计数按钮
function handleCounter(sceneId, buttonName) {
    // 防抖检查：同一场景10秒内不能重复打点
    const now = Date.now();
    const lastTime = state.lastTickTime[sceneId] || 0;
    const timeDiff = (now - lastTime) / 1000; // 转换为秒

    if (timeDiff < 10 && timeDiff > 0) {
        showToast('操作速度太快，请间隔10秒后再操作，本次打点未计入');
        return;
    }

    let scene = state.selectedScenes.find(s => s.id === sceneId);

    // 如果场景不存在，先创建
    if (!scene) {
        const [l1, l2, l3] = sceneId.split('-');
        scene = {
            id: sceneId,
            l1,
            l2,
            l3,
            counts: {}
        };
        state.selectedScenes.push(scene);
    }

    // 初始化计数对象
    if (!scene.counts) {
        scene.counts = {};
    }

    // 增加计数
    scene.counts[buttonName] = (scene.counts[buttonName] || 0) + 1;

    // 记录本次打点时间
    state.lastTickTime[sceneId] = now;

    // 获取备注框的值（从DOM实时获取）
    const noteInput = document.querySelector(`input[onchange*="${sceneId}"]`);
    const noteText = noteInput ? noteInput.value.trim() : '';

    // 记录打点
    recordTick(sceneId, buttonName, noteText);

    // 如果备注不为空，清空备注框并提示
    if (noteText) {
        noteInput.value = '';
        state.notes[sceneId] = '';
        showToast('已嵌入备注');
    }

    // 标记为未保存
    state.lastSaveTime = null;

    saveData();
    // 重新渲染当前标签页，更新计数显示
    const currentTab = document.querySelector('.tab-item.active');
    if (currentTab) {
        const l1 = currentTab.textContent.trim();
        renderTabContent(l1);
    }
    updateSummary();
}

// 撤回上次打点
function undoLastTick() {
    if (state.records.length === 0) {
        showToast('没有可撤回的记录');
        return;
    }

    const lastRecord = state.records[state.records.length - 1];

    if (!confirm(`确定撤回以下打点吗？\n\n场景：${lastRecord.sceneName}\n结果：${lastRecord.result}\n备注：${lastRecord.note || '无'}`)) {
        return;
    }

    // 从records中移除最后一条
    state.records.pop();

    // 重置该场景的防抖时间，允许立即重新打点
    delete state.lastTickTime[lastRecord.sceneId];

    // 减少对应场景的计数
    const scene = state.selectedScenes.find(s => s.id === lastRecord.sceneId);
    if (scene && scene.counts && scene.counts[lastRecord.result]) {
        scene.counts[lastRecord.result]--;

        // 如果计数归零，删除该键
        if (scene.counts[lastRecord.result] === 0) {
            delete scene.counts[lastRecord.result];
        }
    }

    // 重新渲染
    const currentTab = document.querySelector('.tab-item.active');
    if (currentTab) {
        const l1 = currentTab.textContent.trim();
        renderTabContent(l1);
    }
    updateSummary();
    saveData();

    showToast('已撤回打点');
}

// 记录打点
function recordTick(sceneId, result, note) {
    const scene = state.selectedScenes.find(s => s.id === sceneId);
    if (!scene) return;

    // 优先使用保存的基本信息，如果没有则从表单获取
    const basicInfo = state.basicInfo || getBasicInfo();

    state.records.push({
        timestamp: new Date().getTime(),
        date: basicInfo.date,
        startTime: basicInfo.startTime,
        vehicle: basicInfo.vehicle,
        engineer: basicInfo.engineer,
        sceneId,
        scenePath: `${scene.l1} > ${scene.l2} > ${scene.l3}`,
        sceneName: scene.l3,
        result,
        note: note || ''
    });
}

// 获取基本信息
function getBasicInfo() {
    return {
        date: document.getElementById('testDate').value,
        startTime: document.getElementById('startTime').value,
        vehicle: document.getElementById('vehicleSelect').value,
        engineer: document.getElementById('engineerSelect').value
    };
}

// 确认备注
function confirmNote() {
    const note = document.getElementById('noteInput').value.trim();
    const sceneId = state.currentNoteScene;

    const scene = state.selectedScenes.find(s => s.id === sceneId);
    if (scene) {
        scene.abnormalCount++;
        recordTick(sceneId, '异常', note);
    }

    closeNoteModal();
    saveData();
    renderSelectedScenes();
    updateSummary();
}

// 关闭备注弹窗
function closeNoteModal() {
    document.getElementById('noteModal').classList.remove('active');
    state.currentNoteScene = null;
}

// 开始记录
function startRecording() {
    const basicInfo = getBasicInfo();

    if (!basicInfo.date || !basicInfo.startTime || !basicInfo.vehicle || !basicInfo.engineer) {
        showToast('请填写完整的基本信息');
        return;
    }

    // 清理旧数据（开启新任务时清空之前的记录）
    state.selectedScenes = [];
    state.records = [];
    state.notes = {};
    state.lastSaveTime = null;

    // 保存基本信息
    state.basicInfo = basicInfo;
    saveData();

    document.getElementById('basicInfoSection').classList.add('hidden');
    document.getElementById('recordingSection').classList.remove('hidden');
    document.getElementById('headerStatus').textContent = `进行中 - ${basicInfo.vehicle} | ${basicInfo.engineer}`;
    state.isRecording = true;

    // 渲染标签页
    renderTabs();
    if (Object.keys(testScenarios).length > 0) {
        selectTab(Object.keys(testScenarios)[0]);
    }

    // 更新汇总显示
    updateSummary();
    showToast('新任务已开始，旧数据已清理');
}

// 更新汇总
function updateSummary() {
    const total = state.records.length;

    // 异常数 = 所有非第一个按钮的打点总和
    // 对于每个场景，第一个按钮是正常/成功类，第2、3个是异常/失败类
    let abnormal = 0;
    state.records.forEach(r => {
        const sceneButtons = window.scenarioButtonsMap[r.sceneId];
        if (sceneButtons && sceneButtons.length > 0) {
            // 如果打点的按钮名称不是该场景的第一个按钮，则算作异常
            if (r.result !== sceneButtons[0]) {
                abnormal++;
            }
        }
    });

    document.getElementById('totalCount').textContent = total;
    document.getElementById('abnormalCount').textContent = abnormal;
}

// 导出数据
function exportData() {
    if (state.records.length === 0) {
        showToast('暂无打点记录');
        return;
    }

    // 打开日期选择弹窗
    showExportModal();
}

// 显示导出弹窗
function showExportModal() {
    const modal = document.getElementById('exportModal');
    const dateSelector = document.getElementById('dateSelector');

    // 获取所有唯一日期
    const dates = [...new Set(state.records.map(r => r.date))].sort().reverse();

    if (dates.length === 0) {
        showToast('暂无数据可导出');
        return;
    }

    dateSelector.innerHTML = dates.map(date => `
        <div class="date-checkbox" onclick="toggleDate('${date}')" data-date="${date}">
            ${date}
        </div>
    `).join('');

    // 默认选中所有
    dates.forEach(date => {
        const el = dateSelector.querySelector(`[data-date="${date}"]`);
        if (el) el.classList.add('selected');
    });

    modal.classList.add('active');
}

// 切换日期选择
function toggleDate(date) {
    const el = document.querySelector(`.date-checkbox[data-date="${date}"]`);
    if (el) {
        el.classList.toggle('selected');
    }
}

// 全选日期
function selectAllDates() {
    document.querySelectorAll('.date-checkbox').forEach(el => {
        el.classList.add('selected');
    });
}

// 清空日期选择
function clearAllDates() {
    document.querySelectorAll('.date-checkbox').forEach(el => {
        el.classList.remove('selected');
    });
}

// 关闭导出弹窗
function closeExportModal() {
    document.getElementById('exportModal').classList.remove('active');
}

// 确认导出
function confirmExport() {
    const selectedDates = [...document.querySelectorAll('.date-checkbox.selected')]
        .map(el => el.dataset.date);

    if (selectedDates.length === 0) {
        showToast('请至少选择一个日期');
        return;
    }

    // 按日期分组导出
    exportByDates(selectedDates);
    closeExportModal();
}

// 按日期导出
function exportByDates(dates) {
    dates.forEach(date => {
        // 筛选该日期的记录
        const dateRecords = state.records.filter(r => r.date === date);

        if (dateRecords.length === 0) return;

        // 明细表
        const detailSheet = generateDetailSheet(dateRecords);

        // 下载明细表
        downloadCSV(detailSheet, `测试明细_${date}.csv`);
    });

    showToast(`已导出 ${dates.length} 个日期的明细数据`);
}

// 生成明细表（每次打点一行记录）
function generateDetailSheet(records) {
    let csv = '序号,打点时间,测试日期,任务开始时间,车辆编号,测试工程师,一级分类,二级分类,测试用例,打点结果,备注\n';

    records.forEach((r, index) => {
        const time = new Date(r.timestamp).toLocaleString('zh-CN');
        const sceneParts = r.sceneId.split('-');
        const l1 = sceneParts[0] || '';
        const l2 = sceneParts[1] || '';
        const l3 = r.sceneName || '';

        csv += `${index + 1},"${time}",${r.date},${r.startTime},${r.vehicle},${r.engineer},"${l1}","${l2}","${l3}",${r.result},"${r.note}"\n`;
    });

    return csv;
}

// 下载CSV
function downloadCSV(content, filename) {
    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

// 更新UI
function updateUI() {
    updateSummary();
}

// 显示Toast
function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 2000);
}



// 打开设置
function openSettings() {
    document.getElementById('settingsPanel').classList.add('active');
    renderSettings();
}

// 关闭设置
function closeSettings() {
    document.getElementById('settingsPanel').classList.remove('active');
}

// 渲染设置列表
function renderSettings() {
    const vehicleList = document.getElementById('vehicleList');
    const engineerList = document.getElementById('engineerList');

    vehicleList.innerHTML = state.vehicles.map((v, i) => `
        <div class="settings-item">
            <input type="text" value="${v}" onchange="updateVehicle(${i}, this.value)">
            <button class="btn-delete" onclick="deleteVehicle(${i})">×</button>
        </div>
    `).join('');

    engineerList.innerHTML = state.engineers.map((e, i) => `
        <div class="settings-item">
            <input type="text" value="${e}" onchange="updateEngineer(${i}, this.value)">
            <button class="btn-delete" onclick="deleteEngineer(${i})">×</button>
        </div>
    `).join('');
}

// 应用场景配置
function applyScenarioConfig() {
    const config = document.getElementById('scenarioConfig').value.trim();
    if (!config) {
        showToast('请输入场景配置');
        return;
    }

    saveScenarioConfig();
    showToast('场景配置已应用');
}

// 添加车辆
function addVehicle() {
    const name = prompt('请输入车辆编号：');
    if (name && name.trim()) {
        state.vehicles.push(name.trim());
        saveData();
        renderSettings();
        initForm();
        showToast('车辆已添加');
    }
}

// 更新车辆
function updateVehicle(index, value) {
    state.vehicles[index] = value.trim();
    saveData();
    initForm();
}

// 删除车辆
function deleteVehicle(index) {
    if (confirm('确定删除该车辆吗？')) {
        state.vehicles.splice(index, 1);
        saveData();
        renderSettings();
        initForm();
    }
}

// 批量导入车辆
function batchImportVehicles() {
    const input = prompt('请从Excel复制车辆列表，每行一个车辆编号：\n\n示例：\n车辆001\n车辆002\n车辆003');
    if (!input) return;

    const lines = input.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length === 0) {
        showToast('请输入车辆编号');
        return;
    }

    // 合并去重
    const newVehicles = [...new Set([...state.vehicles, ...lines])];
    state.vehicles = newVehicles;

    saveData();
    renderSettings();
    initForm();
    showToast(`已导入 ${lines.length} 个车辆`);
}

// 添加工程师
function addEngineer() {
    const name = prompt('请输入工程师姓名：');
    if (name && name.trim()) {
        state.engineers.push(name.trim());
        saveData();
        renderSettings();
        initForm();
        showToast('工程师已添加');
    }
}

// 更新工程师
function updateEngineer(index, value) {
    state.engineers[index] = value.trim();
    saveData();
    initForm();
}

// 删除工程师
function deleteEngineer(index) {
    if (confirm('确定删除该工程师吗？')) {
        state.engineers.splice(index, 1);
        saveData();
        renderSettings();
        initForm();
    }
}

// 批量导入工程师
function batchImportEngineers() {
    const input = prompt('请从Excel复制工程师列表，每行一个姓名：\n\n示例：\n张三\n李四\n王五');
    if (!input) return;

    const lines = input.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length === 0) {
        showToast('请输入工程师姓名');
        return;
    }

    // 合并去重
    const newEngineers = [...new Set([...state.engineers, ...lines])];
    state.engineers = newEngineers;

    saveData();
    renderSettings();
    initForm();
    showToast(`已导入 ${lines.length} 个工程师`);
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', init);
