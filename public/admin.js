const ioSocket = io();

// サーバーからの強制リロード命令
ioSocket.on('forceReload', () => {
    window.location.reload();
});

document.addEventListener('DOMContentLoaded', () => {
    const socket = io();
    const alertBox = document.getElementById('alert-box');
    const adminPasswordInput = document.getElementById('admin-password');
    if (adminPasswordInput) {
        const savedAdminPw = sessionStorage.getItem('adminPassword');
        if (savedAdminPw && !adminPasswordInput.value) {
            adminPasswordInput.value = savedAdminPw;
        }
        adminPasswordInput.addEventListener('input', () => {
            sessionStorage.setItem('adminPassword', adminPasswordInput.value);
        });
    }
    const addForm = document.getElementById('add-member-form');
    const removeForm = document.getElementById('remove-member-form');
    const removeSelect = document.getElementById('remove-member-select');
    const changeTeamForm = document.getElementById('change-team-form');
    const changeTeamMemberSelect = document.getElementById('change-team-member-select');
    const changeTeamNewTeam = document.getElementById('change-team-new-team');
    const bulkContainer = document.getElementById('bulk-members-container');
    const bulkForm = document.getElementById('bulk-update-form');
    const settingsForm = document.getElementById('settings-form');
    
    // 過去の出欠状況修正用
    const pastMemberSelect = document.getElementById('past-member-select');
    const overridePastForm = document.getElementById('override-past-form');
    const pastStatusSelect = document.getElementById('past-status-select');
    const pastMembersCheckboxes = document.getElementById('past-members-checkboxes');
    let cachedMembers = [];

    // === 緊急事態機能の初期化 ===
    const triggerBtn = document.getElementById('btn-trigger-emergency');
    const resolveBtn = document.getElementById('btn-resolve-emergency');
    const emergencyReasonInput = document.getElementById('emergency-reason');
    
    if (triggerBtn && resolveBtn) {
        socket.on('emergencyStateUpdate', (state) => {
            if (state.active) {
                triggerBtn.style.display = 'none';
                resolveBtn.style.display = 'block';
                emergencyReasonInput.value = state.reason;
                emergencyReasonInput.disabled = true;
                emergencyReasonInput.style.background = '#fee2e2';
            } else {
                triggerBtn.style.display = 'block';
                resolveBtn.style.display = 'none';
                emergencyReasonInput.value = '';
                emergencyReasonInput.disabled = false;
                emergencyReasonInput.style.background = 'white';
            }
        });
        socket.emit('checkEmergencyState');

        triggerBtn.addEventListener('click', () => {
            const emergencyPass = prompt('緊急事態発令用パスワードを入力してください:');
            if (!emergencyPass) return;
            
            if (!confirm('本当に発令しますか？全部員の画面がロックされ、本日は強制休日扱いとなります。')) return;
            
            const reason = emergencyReasonInput.value.trim();
            socket.emit('triggerEmergency', { emergencyPassword: emergencyPass, reason }, (res) => {
                if (res.success) {
                    showAlert('成功', '非常事態措置を発令し、全画面を強制ロックしました。', 'success');
                    if (typeof loadSettings === 'function') loadSettings();
                } else {
                    showAlert('エラー', res.message || '権限がありません。', 'error');
                }
            });
        });

        resolveBtn.addEventListener('click', () => {
            const emergencyPass = prompt('緊急事態解除用パスワードを入力してください:');
            if (!emergencyPass) return;
            
            if (!confirm('本当に解除して通常状態に戻しますか？')) return;
            
            socket.emit('resolveEmergency', { emergencyPassword: emergencyPass }, (res) => {
                if (res.success) {
                    showAlert('成功', 'システムロックを解除しました。', 'success');
                } else {
                    showAlert('エラー', res.message || '権限がありません。', 'error');
                }
            });
        });
    }

    // 削除用・修正用リストの読み込み
    function loadMembers() {
        removeSelect.innerHTML = '<option value="" disabled selected>名前を選択してください</option>';
        pastMemberSelect.innerHTML = '<option value="" disabled selected>名前を選択</option>';
        if (changeTeamMemberSelect) changeTeamMemberSelect.innerHTML = '<option value="" disabled selected>名前を選択してください</option>';
        const taskPermissionMemberSelect = document.getElementById('task-permission-member-select');
        if (taskPermissionMemberSelect) taskPermissionMemberSelect.innerHTML = '<option value="" disabled selected>名前を選択してください</option>';
        
        fetch('/api/members')
            .then(res => res.json())
            .then(members => {
                cachedMembers = members;
                const prevCheckedIds = new Set(
                    Array.from(document.querySelectorAll('.past-member-cb:checked')).map(cb => String(cb.value))
                );
                if (pastMembersCheckboxes) pastMembersCheckboxes.innerHTML = '';
                bulkContainer.innerHTML = '';
                members.forEach(m => {
                    const opt = document.createElement('option');
                    opt.value = m.id;
                    opt.textContent = m.name;
                    removeSelect.appendChild(opt);

                    const opt2 = document.createElement('option');
                    opt2.value = m.id;
                    opt2.textContent = `${m.name} (${m.team || '共通'})`;
                    pastMemberSelect.appendChild(opt2);

                    if (pastMembersCheckboxes) {
                        const label = document.createElement('label');
                        label.style.cssText = 'display: flex; align-items: center; gap: 6px; padding: 4px 6px; background: #fff; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 0.88rem; font-weight: 500; margin: 0; cursor: pointer;';
                        const cb = document.createElement('input');
                        cb.type = 'checkbox';
                        cb.className = 'past-member-cb';
                        cb.value = m.id;
                        cb.dataset.team = m.team || '共通';
                        cb.style.width = 'auto';
                        if (prevCheckedIds.has(String(m.id))) cb.checked = true;
                        cb.addEventListener('change', () => {
                            if (typeof updateRangePreview === 'function') updateRangePreview();
                        });
                        const span = document.createElement('span');
                        span.textContent = `${m.name} (${m.team || '共通'})`;
                        label.appendChild(cb);
                        label.appendChild(span);
                        pastMembersCheckboxes.appendChild(label);
                    }

                    const opt3 = document.createElement('option');
                    opt3.value = m.id;
                    opt3.textContent = `${m.name} (${m.team || '共通'})`;
                    if(changeTeamMemberSelect) changeTeamMemberSelect.appendChild(opt3);
                    
                    const taskPermissionMemberSelect = document.getElementById('task-permission-member-select');
                    if (taskPermissionMemberSelect) {
                        const opt4 = document.createElement('option');
                        opt4.value = m.id;
                        opt4.textContent = `${m.name} ${m.canAssignTasks ? '✅[権限あり]' : ''}`;
                        taskPermissionMemberSelect.appendChild(opt4);
                    }

                    // 一括変更用の行生成
                    const row = document.createElement('div');
                    row.className = 'bulk-member-row';
                    row.dataset.id = m.id;
                    row.dataset.name = m.name;
                    row.dataset.origStatus = m.status;
                    row.dataset.origLocation = m.location;
                    row.style.cssText = "display: flex; gap: 10px; align-items: center; background: #F9FAFB; padding: 8px 10px; border-radius: 8px; flex-wrap: wrap;";
                    
                    row.innerHTML = `
                        <div style="flex: 1; font-weight: bold;">${m.name}</div>
                        <select class="bulk-status" style="width: 90px; padding: 6px; border-radius: 4px; border: 1px solid #D1D5DB;">
                            <option value="-" ${m.status==='-'?'selected':''}>-</option>
                            <option value="連絡無し" ${m.status==='連絡無し'?'selected':''}>連絡無し</option>
                            <option value="出席" ${m.status==='出席'?'selected':''}>出席</option>
                            <option value="退席" ${m.status==='退席'?'selected':''}>退席</option>
                            <option value="早退" ${m.status==='早退'?'selected':''}>早退</option>
                            <option value="遅刻" ${m.status==='遅刻'?'selected':''}>遅刻</option>
                            <option value="欠席" ${m.status==='欠席'?'selected':''}>欠席</option>
                            <option value="休憩" ${m.status==='休憩'?'selected':''}>休憩</option>
                            <option value="一時外出" ${m.status==='一時外出'?'selected':''}>一時外出</option>
                        </select>
                        <select class="bulk-location" style="width: 130px; padding: 6px; border-radius: 4px; border: 1px solid #D1D5DB;" ${(m.status !== '出席') ? 'disabled' : ''}>
                            <option value="-" ${m.location==='-'?'selected':''}>-</option>
                            <option value="体育館" ${m.location==='体育館'?'selected':''}>体育館</option>
                            <option value="部室（加工場）" ${m.location==='部室（加工場）'?'selected':''}>部室（加工場）</option>
                            <option value="校内" ${m.location==='校内'?'selected':''}>校内</option>
                        </select>
                    `;
                    
                    const statusSelect = row.querySelector('.bulk-status');
                    const locationSelect = row.querySelector('.bulk-location');
                    statusSelect.addEventListener('change', () => {
                        if (statusSelect.value === '出席') {
                            locationSelect.disabled = false;
                        } else {
                            locationSelect.value = '-';
                            locationSelect.disabled = true;
                        }
                    });
                    
                bulkContainer.appendChild(row);
                });
                if (typeof updateRangePreview === 'function') updateRangePreview();
            });
    }

    const taskPermissionForm = document.getElementById('change-task-permission-form');
    const taskPermissionMemberSelect = document.getElementById('task-permission-member-select');
    const taskPermissionAction = document.getElementById('task-permission-action');

    const overrideStartDateInput = document.getElementById('override-start-date');
    const overrideEndDateInput = document.getElementById('override-end-date');
    const overrideTypeSelect = document.getElementById('override-type');
    const customTimeInputs = document.getElementById('custom-time-inputs');
    const overrideStartTime = document.getElementById('override-start-time');
    const overrideEndTime = document.getElementById('override-end-time');
    const addOverrideBtn = document.getElementById('add-override-btn');

    overrideTypeSelect.addEventListener('change', () => {
        if (overrideTypeSelect.value === 'custom') {
            customTimeInputs.style.display = 'flex';
        } else {
            customTimeInputs.style.display = 'none';
        }
    });
    const overrideDatesList = document.getElementById('override-dates-list');

    let currentWeekdayDates = [];
    let currentHolidayDates = [];
    let currentOffDates = [];
    let currentCustomDates = {};
    let currentCustomRatePeriod = null;

    function getTypeLabel(type) {
        if(type === 'weekday') return { label: '平日扱い (16:30〜)', color: '#2563EB', bg: '#EFF6FF' };
        if(type === 'holiday') return { label: '土曜扱い (9:30〜)', color: '#D97706', bg: '#FEF3C7' };
        if(type === 'off') return { label: '休み (部活なし)', color: '#059669', bg: '#D1FAE5' };
        return { label: '', color: '#000', bg: '#fff' };
    }

    function renderOverrideDates() {
        overrideDatesList.innerHTML = '';
        
        let allOverrides = [];
        currentWeekdayDates.forEach(d => allOverrides.push({ date: d, type: 'weekday' }));
        currentHolidayDates.forEach(d => allOverrides.push({ date: d, type: 'holiday' }));
        currentOffDates.forEach(d => allOverrides.push({ date: d, type: 'off' }));
        Object.keys(currentCustomDates).forEach(d => allOverrides.push({ date: d, type: 'custom', timeStr: `${currentCustomDates[d].start}〜${currentCustomDates[d].end}` }));
        
        allOverrides.sort((a,b) => a.date.localeCompare(b.date));

        allOverrides.forEach(item => {
            let style;
            if (item.type === 'custom') {
                style = { label: `時間指定 (${item.timeStr})`, color: '#7E22CE', bg: '#F3E8FF' }; // Purple for custom
            } else {
                style = getTypeLabel(item.type);
            }
            const li = document.createElement('li');
            li.style.cssText = `background: ${style.bg}; color: ${style.color}; padding: 4px 12px; border-radius: 20px; display: flex; align-items: center; gap: 8px; font-size: 0.95rem;`;
            li.innerHTML = `
                <span><strong>${item.date}</strong> : ${style.label}</span>
                <button type="button" data-date="${item.date}" data-type="${item.type}" class="remove-override-btn" style="border: none; background: transparent; color: ${style.color}; cursor: pointer; line-height: 1; font-size: 1.2rem; margin-left: 5px;">&times;</button>
            `;
            overrideDatesList.appendChild(li);
        });

        document.querySelectorAll('.remove-override-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const removeDate = e.target.dataset.date;
                const removeType = e.target.dataset.type;
                if (removeType === 'weekday') currentWeekdayDates = currentWeekdayDates.filter(d => d !== removeDate);
                if (removeType === 'holiday') currentHolidayDates = currentHolidayDates.filter(d => d !== removeDate);
                if (removeType === 'off') currentOffDates = currentOffDates.filter(d => d !== removeDate);
                if (removeType === 'custom') delete currentCustomDates[removeDate];
                renderOverrideDates();
            });
        });
    }

    addOverrideBtn.addEventListener('click', () => {
        const startVal = overrideStartDateInput.value;
        const endVal = overrideEndDateInput.value;
        const typeVal = overrideTypeSelect.value;
        if (!startVal || !endVal) return;

        const start = new Date(startVal);
        const end = new Date(endVal);
        if (start > end) {
            showAlert('エラー', '終了日は開始日以降にしてください。', 'error');
            return;
        }

        let current = new Date(start);
        let added = false;
        while (current <= end) {
            const localDate = new Date(current.getTime() - (current.getTimezoneOffset() * 60000));
            const dateStr = localDate.toISOString().split('T')[0];

            currentWeekdayDates = currentWeekdayDates.filter(d => d !== dateStr);
            currentHolidayDates = currentHolidayDates.filter(d => d !== dateStr);
            currentOffDates = currentOffDates.filter(d => d !== dateStr);
            delete currentCustomDates[dateStr];

            if (typeVal === 'weekday') currentWeekdayDates.push(dateStr);
            if (typeVal === 'holiday') currentHolidayDates.push(dateStr);
            if (typeVal === 'off') currentOffDates.push(dateStr);
            if (typeVal === 'custom') {
                currentCustomDates[dateStr] = { start: overrideStartTime.value, end: overrideEndTime.value };
            }
            
            added = true;
            current.setDate(current.getDate() + 1);
        }

        if (added) renderOverrideDates();
        overrideStartDateInput.value = '';
        overrideEndDateInput.value = '';
    });

    function renderCustomRatePeriod() {
        const statusEl = document.getElementById('rate-period-current');
        const titleInput = document.getElementById('rate-period-title');
        const startInput = document.getElementById('rate-period-start');
        const endInput = document.getElementById('rate-period-end');

        if (currentCustomRatePeriod && currentCustomRatePeriod.startDate) {
            if (titleInput) titleInput.value = currentCustomRatePeriod.title || '';
            if (startInput) startInput.value = currentCustomRatePeriod.startDate || '';
            if (endInput) endInput.value = currentCustomRatePeriod.endDate || '';
            if (statusEl) {
                const rangeStr = currentCustomRatePeriod.endDate
                    ? `${currentCustomRatePeriod.startDate} 〜 ${currentCustomRatePeriod.endDate}`
                    : `${currentCustomRatePeriod.startDate} 〜 本日（経過集計）`;
                statusEl.innerHTML = `<strong>現在の設定:</strong> ${escapeHtml(currentCustomRatePeriod.title || '指定期間の出席率')} （${escapeHtml(rangeStr)}）`;
                statusEl.style.background = '#EEF2FF';
                statusEl.style.borderColor = '#C7D2FE';
                statusEl.style.color = '#312E81';
            }
        } else {
            if (titleInput) titleInput.value = '';
            if (startInput) startInput.value = '';
            if (endInput) endInput.value = '';
            if (statusEl) {
                statusEl.textContent = '現在の設定: なし（活動履歴には4月1日からの累計のみ表示されます）';
                statusEl.style.background = '#F8FAFC';
                statusEl.style.borderColor = '#E2E8F0';
                statusEl.style.color = '#64748B';
            }
        }
    }

    const ratePeriodForm = document.getElementById('rate-period-form');
    if (ratePeriodForm) {
        ratePeriodForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const adminPassword = (adminPasswordInput && adminPasswordInput.value) || sessionStorage.getItem('adminPassword') || '';
            if (!adminPassword) {
                showAlert('エラー', '管理用パスワードを入力してください。', 'error');
                adminPasswordInput?.focus();
                return;
            }
            const title = document.getElementById('rate-period-title').value.trim();
            const startDate = document.getElementById('rate-period-start').value;
            const endDate = document.getElementById('rate-period-end').value;
            if (!title || !startDate) {
                showAlert('エラー', '表示名称と開始日を入力してください。', 'error');
                return;
            }
            if (endDate && startDate > endDate) {
                showAlert('エラー', '終了日は開始日以降にしてください。', 'error');
                return;
            }
            const nextPeriod = { title, startDate, endDate: endDate || '' };
            socket.emit('updateSettings', { adminPassword, newSettings: { customRatePeriod: nextPeriod } }, (res) => {
                if (res && res.success) {
                    currentCustomRatePeriod = res.settings.customRatePeriod || null;
                    renderCustomRatePeriod();
                    showAlert('成功', `「${title}」を保存しました。`, 'success');
                } else {
                    showAlert('エラー', (res && res.message) || '保存に失敗しました。', 'error');
                }
            });
        });
    }

    document.getElementById('rate-period-clear-btn')?.addEventListener('click', () => {
        const adminPassword = (adminPasswordInput && adminPasswordInput.value) || sessionStorage.getItem('adminPassword') || '';
        if (!adminPassword) {
            showAlert('エラー', '管理用パスワードを入力してください。', 'error');
            adminPasswordInput?.focus();
            return;
        }
        if (!confirm('指定期間の出席率設定をクリアしますか？')) return;
        socket.emit('updateSettings', { adminPassword, newSettings: { customRatePeriod: null } }, (res) => {
            if (res && res.success) {
                currentCustomRatePeriod = null;
                renderCustomRatePeriod();
                showAlert('成功', '指定期間の設定をクリアしました。', 'success');
            } else {
                showAlert('エラー', (res && res.message) || 'クリアに失敗しました。', 'error');
            }
        });
    });

    function loadSettings() {
        socket.emit('getSettings', (res) => {
            if (res.success) {
                currentWeekdayDates = res.settings.weekdayDates || [];
                currentHolidayDates = res.settings.holidayDates || [];
                currentOffDates = res.settings.offDates || [];
                currentCustomDates = res.settings.customDates || {};
                currentCustomRatePeriod = res.settings.customRatePeriod || null;
                renderOverrideDates();
                renderCustomRatePeriod();
                if (typeof renderPastCalendar === 'function') renderPastCalendar();
            }
        });
    }

    loadMembers();
    loadSettings();

    socket.on('memberListUpdated', () => {
        loadMembers();
    });

    // メンバー追加処理
    addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const adminPassword = adminPasswordInput.value;
        const name = document.getElementById('new-member-name').value;
        const teamEl = document.getElementById('new-member-team');
        const team = teamEl ? teamEl.value : '共通';

        if (!adminPassword) {
            showAlert('エラー', '設定用パスワードを入力してください。', 'error');
            return;
        }

        socket.emit('addMember', { adminPassword, name, team }, (res) => {
            if (res.success) {
                showAlert('成功', `${name} さん（${team}）を追加しました。`, 'success');
                document.getElementById('new-member-name').value = '';
            } else {
                showAlert('エラー', res.message, 'error');
            }
        });
    });

    // 所属チームの変更処理
    if (changeTeamForm) {
        changeTeamForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const adminPassword = adminPasswordInput.value;
            const id = changeTeamMemberSelect.value;
            const newTeam = changeTeamNewTeam.value;
            const name = changeTeamMemberSelect.options[changeTeamMemberSelect.selectedIndex]?.textContent.split(' ')[0];

            if (!adminPassword) {
                showAlert('エラー', '設定用パスワードを入力してください。', 'error');
                return;
            }
            if (!id) return;

            socket.emit('changeTeam', { adminPassword, id, newTeam }, (res) => {
                if (res.success) {
                    showAlert('成功', `${name} さんを ${newTeam} に移動しました。`, 'success');
                    changeTeamMemberSelect.value = '';
                } else {
                    showAlert('エラー', res.message, 'error');
                }
            });
        });
    }

    // タスク権限の変更処理
    if (taskPermissionForm) {
        taskPermissionForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const adminPassword = adminPasswordInput.value;
            const id = taskPermissionMemberSelect.value;
            const canAssign = document.getElementById('task-permission-action').value === 'true';

            if (!adminPassword) {
                showAlert('エラー', '設定用パスワードを入力してください。', 'error');
                return;
            }
            if (!id) return;

            socket.emit('setTaskPermission', { adminPassword, targetId: id, canAssign }, (res) => {
                if (res.success) {
                    const statusStr = canAssign ? '付与' : '剥奪';
                    showAlert('成功', `${res.memberName} さんのリーダー権限を${statusStr}しました。`, 'success');
                    taskPermissionMemberSelect.value = '';
                } else {
                    showAlert('エラー', res.message, 'error');
                }
            });
        });
    }

    // メンバー削除処理
    removeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const adminPassword = adminPasswordInput.value;
        const id = removeSelect.value;
        const name = removeSelect.options[removeSelect.selectedIndex]?.textContent;

        if (!adminPassword) {
            showAlert('エラー', '設定用パスワードを入力してください。', 'error');
            return;
        }
        if (!id) return;

        if (!confirm(`本当に ${name} さんを削除しますか？`)) {
            return;
        }

        socket.emit('removeMember', { adminPassword, id }, (res) => {
            if (res.success) {
                showAlert('成功', `${name} さんを削除しました。`, 'success');
                removeSelect.value = '';
            } else {
                showAlert('エラー', res.message, 'error');
            }
        });
    });

    // メンバー一括変更処理
    bulkForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const adminPassword = adminPasswordInput.value;
        if (!adminPassword) {
            showAlert('エラー', '設定用パスワードを入力してください。', 'error');
            return;
        }

        const rows = document.querySelectorAll('.bulk-member-row');
        let updatePromises = [];
        let updatedCount = 0;

        rows.forEach(row => {
            const id = row.dataset.id;
            const name = row.dataset.name;
            const origStatus = row.dataset.origStatus;
            const origLocation = row.dataset.origLocation;
            const status = row.querySelector('.bulk-status').value;
            const location = row.querySelector('.bulk-location').value;

            if (status !== origStatus || location !== origLocation) {
                const reason = (status === '欠席' || status === '遅刻' || status === '一時外出') ? '管理者による強制変更' : '';
                updatedCount++;
                updatePromises.push(new Promise((resolve) => {
                    socket.emit('updateStatus', { id, password: adminPassword, newStatus: status, newLocation: location, reason }, (res) => {
                        resolve(res); // 以前の resolve(res.success) から res 全体を返すように変更
                    });
                }));
            }
        });

        if (updatedCount === 0) {
            showAlert('情報', '変更された部員はいませんでした。', 'success');
            return;
        }

        Promise.all(updatePromises).then(results => {
            const successCount = results.filter(r => r.success).length;
            if (successCount === 0) {
                // 失敗した理由を集めて表示する
                const errorMsg = results.find(r => !r.success)?.message || "不明なエラー";
                showAlert('エラー', `更新0名。理由: ${errorMsg}`, 'error');
            } else {
                showAlert('成功', `${successCount}名のステータスを一括更新しました！`, 'success');
            }
            loadMembers(); // 全てのフォーム項目を最新の状態にリセット
        });
    });

    // 休日設定更新処理
    settingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const adminPassword = adminPasswordInput.value;
        if (!adminPassword) {
            alert('【エラー】設定用パスワードを入力してから保存ボタンを押してください！');
            showAlert('エラー', '設定用パスワードを入力してください。', 'error');
            return;
        }
        
        socket.emit('updateSettings', { adminPassword, newSettings: { weekdayDates: currentWeekdayDates, holidayDates: currentHolidayDates, offDates: currentOffDates, customDates: currentCustomDates } }, (res) => {
            if (res.success) {
                alert('【成功】設定を保存しました！カレンダーをご確認ください。');
                showAlert('成功', '例外日程を保存しました。', 'success');
            } else {
                alert('【エラー】' + res.message);
                showAlert('エラー', res.message, 'error');
            }
        });
    });

    // === 過去の出欠状況の修正・一括入力処理 ===
    let activePastMode = 'range';
    const pastModeTabs = document.querySelectorAll('.past-mode-tab');
    const pastPanels = {
        'range': document.getElementById('past-panel-range'),
        'member-days': document.getElementById('past-panel-member-days'),
        'date-members': document.getElementById('past-panel-date-members')
    };

    const pastStartDateInput = document.getElementById('past-start-date');
    const pastEndDateInput = document.getElementById('past-end-date');
    const pastSkipOffDaysCb = document.getElementById('past-skip-off-days');
    const pastWeekdayCbs = document.querySelectorAll('.past-weekday-cb');
    const pastUseRuleTimeCb = document.getElementById('past-use-rule-time');
    const pastManualTimeInputs = document.getElementById('past-manual-time-inputs');
    const pastStartTimeInput = document.getElementById('past-start-time');
    const pastEndTimeInput = document.getElementById('past-end-time');
    const pastRangePreview = document.getElementById('past-range-preview');

    const escapeHtml = (str) => String(str || '').replace(/[&<>"']/g, s => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));

    const formatLocalYmd = (date) => {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };

    const parseLocalYmd = (ymd) => {
        const [y, m, d] = ymd.split('-').map(n => parseInt(n, 10));
        return new Date(y, m - 1, d);
    };

    const getDateRuleInfo = (ymd) => {
        const d = parseLocalYmd(ymd);
        const dow = d.getDay();
        const dowNames = ['日', '月', '火', '水', '木', '金', '土'];
        const isOff = currentOffDates.includes(ymd);
        const isHoliday = currentHolidayDates.includes(ymd);
        const isWeekday = currentWeekdayDates.includes(ymd);
        const customObj = currentCustomDates[ymd];

        let ruleLabel = '平日';
        let defaultStart = '16:30';
        let defaultEnd = '18:30';
        let isRestDay = false;

        if (isOff) {
            ruleLabel = '休養日';
            defaultStart = '09:30';
            defaultEnd = '18:30';
            isRestDay = true;
        } else if (customObj) {
            ruleLabel = `時間指定 (${customObj.start}〜${customObj.end})`;
            defaultStart = customObj.start.slice(0, 5);
            defaultEnd = customObj.end.slice(0, 5);
        } else if (isWeekday) {
            ruleLabel = '平日扱い';
            defaultStart = '16:30';
            defaultEnd = '18:30';
        } else if (isHoliday) {
            ruleLabel = '休日設定';
            defaultStart = '09:30';
            defaultEnd = '18:30';
            isRestDay = true;
        } else if (dow === 0) {
            ruleLabel = '日曜';
            defaultStart = '09:30';
            defaultEnd = '18:30';
            isRestDay = true;
        } else if (dow === 6) {
            ruleLabel = '土曜';
            defaultStart = '09:30';
            defaultEnd = '18:30';
        }

        return { dow, dowName: dowNames[dow], ruleLabel, defaultStart, defaultEnd, isRestDay, isOff, isHoliday };
    };

    const getFilteredDatesInRange = (startStr, endStr, skipOffDays, allowedWeekdaysSet) => {
        if (!startStr) return [];
        const effectiveEnd = endStr || startStr;
        const start = parseLocalYmd(startStr);
        const end = parseLocalYmd(effectiveEnd);
        if (start > end) return null;

        const dates = [];
        const cur = new Date(start);
        let guard = 0;
        while (cur <= end && guard < 400) {
            const ymd = formatLocalYmd(cur);
            const info = getDateRuleInfo(ymd);
            const weekdayOk = allowedWeekdaysSet ? allowedWeekdaysSet.has(info.dow) : true;
            const offOk = skipOffDays ? (!info.isOff && !info.isHoliday) : true;
            if (weekdayOk && offOk) {
                dates.push(ymd);
            }
            cur.setDate(cur.getDate() + 1);
            guard++;
        }
        return dates;
    };

    let activeDateMethod = 'calendar';
    const pastDateMethodBtns = document.querySelectorAll('.past-date-method-btn');
    const pastDateCalendarBox = document.getElementById('past-date-calendar-box');
    const pastDateSpanBox = document.getElementById('past-date-span-box');

    const selectedCalendarDates = new Set();
    const calInitNow = new Date();
    let calViewYear = calInitNow.getFullYear();
    let calViewMonth = calInitNow.getMonth();

    const pastCalMonthLabel = document.getElementById('past-cal-month-label');
    const pastCalGrid = document.getElementById('past-cal-grid');
    const pastCalSelectedWrap = document.getElementById('past-cal-selected-wrap');
    const pastCalSelectedChips = document.getElementById('past-cal-selected-chips');

    function renderSelectedDateChips() {
        if (!pastCalSelectedWrap || !pastCalSelectedChips) return;
        const sorted = Array.from(selectedCalendarDates).sort();
        if (sorted.length === 0) {
            pastCalSelectedWrap.style.display = 'none';
            pastCalSelectedChips.innerHTML = '';
            return;
        }
        pastCalSelectedWrap.style.display = 'block';
        pastCalSelectedChips.innerHTML = '';
        sorted.forEach(ymd => {
            const info = getDateRuleInfo(ymd);
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.title = 'クリックで選択解除';
            chip.style.cssText = 'display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; border: 1px solid #C7D2FE; background: #EEF2FF; color: #312E81; font-size: 0.78rem; font-weight: 600; cursor: pointer;';
            chip.textContent = `${ymd} (${info.dowName}) ×`;
            chip.addEventListener('click', () => {
                selectedCalendarDates.delete(ymd);
                renderPastCalendar();
                renderSelectedDateChips();
                updateRangePreview();
            });
            pastCalSelectedChips.appendChild(chip);
        });
    }

    function renderPastCalendar() {
        if (!pastCalGrid || !pastCalMonthLabel) return;
        pastCalMonthLabel.textContent = `${calViewYear}年${calViewMonth + 1}月`;
        pastCalGrid.innerHTML = '';

        const firstDay = new Date(calViewYear, calViewMonth, 1);
        const startDow = firstDay.getDay();
        const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
        const todayYmd = formatLocalYmd(new Date());

        for (let i = 0; i < startDow; i++) {
            const blank = document.createElement('div');
            pastCalGrid.appendChild(blank);
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const ymd = `${calViewYear}-${String(calViewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const info = getDateRuleInfo(ymd);
            const isSelected = selectedCalendarDates.has(ymd);
            const isToday = ymd === todayYmd;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.title = `${ymd} (${info.dowName}) - ${info.ruleLabel}`;

            let bg = '#FFFFFF';
            let color = '#1F2937';
            let border = '1px solid #E5E7EB';
            if (isSelected) {
                bg = '#4F46E5';
                color = '#FFFFFF';
                border = '1px solid #4338CA';
            } else if (info.isRestDay) {
                bg = '#FEF2F2';
                color = '#B91C1C';
                border = '1px solid #FECACA';
            } else if (info.dow === 6) {
                bg = '#EFF6FF';
                color = '#1D4ED8';
                border = '1px solid #BFDBFE';
            }

            const ringStyle = isToday ? 'box-shadow: inset 0 0 0 2px #818CF8;' : '';
            btn.style.cssText = `padding: 6px 2px; border-radius: 6px; border: ${border}; background: ${bg}; color: ${color}; font-weight: ${isSelected ? '700' : '500'}; font-size: 0.85rem; cursor: pointer; display: flex; flex-direction: column; align-items: center; line-height: 1.2; ${ringStyle}`;

            const numSpan = document.createElement('span');
            numSpan.textContent = String(day);
            btn.appendChild(numSpan);

            if (info.isOff || info.isHoliday) {
                const subSpan = document.createElement('span');
                subSpan.textContent = '休';
                subSpan.style.cssText = `font-size: 0.65rem; opacity: ${isSelected ? '0.9' : '0.75'};`;
                btn.appendChild(subSpan);
            } else if (currentCustomDates[ymd]) {
                const subSpan = document.createElement('span');
                subSpan.textContent = '時';
                subSpan.style.cssText = `font-size: 0.65rem; opacity: ${isSelected ? '0.9' : '0.75'};`;
                btn.appendChild(subSpan);
            }

            btn.addEventListener('click', () => {
                if (selectedCalendarDates.has(ymd)) {
                    selectedCalendarDates.delete(ymd);
                } else {
                    selectedCalendarDates.add(ymd);
                }
                renderPastCalendar();
                renderSelectedDateChips();
                updateRangePreview();
            });

            pastCalGrid.appendChild(btn);
        }
    }

    pastDateMethodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            activeDateMethod = btn.dataset.dateMethod;
            pastDateMethodBtns.forEach(b => {
                const active = b.dataset.dateMethod === activeDateMethod;
                b.style.background = active ? '#EEF2FF' : '#f9fafb';
                b.style.color = active ? '#312E81' : '#374151';
                b.style.borderColor = active ? '#4F46E5' : '#d1d5db';
            });
            if (pastDateCalendarBox) pastDateCalendarBox.style.display = activeDateMethod === 'calendar' ? 'block' : 'none';
            if (pastDateSpanBox) pastDateSpanBox.style.display = activeDateMethod === 'span' ? 'block' : 'none';
            updateRangePreview();
        });
    });

    document.getElementById('past-cal-prev')?.addEventListener('click', () => {
        calViewMonth--;
        if (calViewMonth < 0) {
            calViewMonth = 11;
            calViewYear--;
        }
        renderPastCalendar();
    });
    document.getElementById('past-cal-next')?.addEventListener('click', () => {
        calViewMonth++;
        if (calViewMonth > 11) {
            calViewMonth = 0;
            calViewYear++;
        }
        renderPastCalendar();
    });
    document.getElementById('past-cal-today')?.addEventListener('click', () => {
        const now = new Date();
        calViewYear = now.getFullYear();
        calViewMonth = now.getMonth();
        renderPastCalendar();
    });
    document.getElementById('past-cal-select-month-active')?.addEventListener('click', () => {
        const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
        for (let day = 1; day <= daysInMonth; day++) {
            const ymd = `${calViewYear}-${String(calViewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            if (!getDateRuleInfo(ymd).isRestDay) {
                selectedCalendarDates.add(ymd);
            }
        }
        renderPastCalendar();
        renderSelectedDateChips();
        updateRangePreview();
    });
    document.getElementById('past-cal-clear-month')?.addEventListener('click', () => {
        const prefix = `${calViewYear}-${String(calViewMonth + 1).padStart(2, '0')}-`;
        Array.from(selectedCalendarDates).forEach(ymd => {
            if (ymd.startsWith(prefix)) selectedCalendarDates.delete(ymd);
        });
        renderPastCalendar();
        renderSelectedDateChips();
        updateRangePreview();
    });
    document.getElementById('past-cal-clear-all')?.addEventListener('click', () => {
        selectedCalendarDates.clear();
        renderPastCalendar();
        renderSelectedDateChips();
        updateRangePreview();
    });

    renderPastCalendar();

    function updateRangePreview() {
        if (!pastRangePreview) return;
        const selectedMembers = document.querySelectorAll('.past-member-cb:checked').length;

        if (activeDateMethod === 'calendar') {
            const dateCount = selectedCalendarDates.size;
            if (dateCount === 0) {
                pastRangePreview.style.background = '#EEF2FF';
                pastRangePreview.style.color = '#3730A3';
                pastRangePreview.textContent = `対象: ${selectedMembers}名 × 0日（カレンダーから日付を選択してください）`;
                return;
            }
            const total = selectedMembers * dateCount;
            if (total > 3000) {
                pastRangePreview.style.background = '#FEF2F2';
                pastRangePreview.style.color = '#B91C1C';
                pastRangePreview.textContent = `対象: ${selectedMembers}名 × ${dateCount}日 = 計${total}件（上限3000件を超えています）`;
            } else {
                pastRangePreview.style.background = '#EEF2FF';
                pastRangePreview.style.color = '#3730A3';
                pastRangePreview.textContent = `対象: ${selectedMembers}名 × ${dateCount}日 = 計${total}件`;
            }
            return;
        }

        const startVal = pastStartDateInput ? pastStartDateInput.value : '';
        const endVal = pastEndDateInput ? pastEndDateInput.value : '';
        const skipOff = pastSkipOffDaysCb ? pastSkipOffDaysCb.checked : true;
        const allowedWeekdays = new Set(
            Array.from(pastWeekdayCbs).filter(cb => cb.checked).map(cb => parseInt(cb.value, 10))
        );

        if (!startVal) {
            pastRangePreview.style.background = '#EEF2FF';
            pastRangePreview.style.color = '#3730A3';
            pastRangePreview.textContent = `対象: ${selectedMembers}名 × 0日（開始日を選択してください）`;
            return;
        }

        const dates = getFilteredDatesInRange(startVal, endVal, skipOff, allowedWeekdays);
        if (dates === null) {
            pastRangePreview.style.background = '#FEF2F2';
            pastRangePreview.style.color = '#B91C1C';
            pastRangePreview.textContent = 'エラー: 終了日は開始日以降を指定してください。';
            return;
        }

        const total = selectedMembers * dates.length;
        if (total > 3000) {
            pastRangePreview.style.background = '#FEF2F2';
            pastRangePreview.style.color = '#B91C1C';
            pastRangePreview.textContent = `対象: ${selectedMembers}名 × ${dates.length}日 = 計${total}件（上限3000件を超えています）`;
        } else {
            pastRangePreview.style.background = '#EEF2FF';
            pastRangePreview.style.color = '#3730A3';
            pastRangePreview.textContent = `対象: ${selectedMembers}名 × ${dates.length}日 = 計${total}件`;
        }
    }

    // タブ切替
    pastModeTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const mode = tab.dataset.mode;
            activePastMode = mode;
            pastModeTabs.forEach(t => {
                const isActive = t.dataset.mode === mode;
                t.style.background = isActive ? '#4F46E5' : '#f9fafb';
                t.style.color = isActive ? '#fff' : '#374151';
                t.style.borderColor = isActive ? '#4F46E5' : '#d1d5db';
            });
            Object.entries(pastPanels).forEach(([k, el]) => {
                if (el) el.style.display = (k === mode) ? 'block' : 'none';
            });
        });
    });

    // クイック部員選択ボタン
    const setPastMembersSelection = (predicate) => {
        document.querySelectorAll('.past-member-cb').forEach(cb => {
            cb.checked = predicate(cb);
        });
        updateRangePreview();
    };
    document.getElementById('past-select-all')?.addEventListener('click', () => setPastMembersSelection(() => true));
    document.getElementById('past-select-none')?.addEventListener('click', () => setPastMembersSelection(() => false));
    document.getElementById('past-select-team-a')?.addEventListener('click', () => setPastMembersSelection(cb => cb.dataset.team === 'A'));
    document.getElementById('past-select-team-b')?.addEventListener('click', () => setPastMembersSelection(cb => cb.dataset.team === 'B'));

    // 日付・フィルタ変更時にプレビュー更新
    [pastStartDateInput, pastEndDateInput, pastSkipOffDaysCb].forEach(el => {
        el?.addEventListener('change', updateRangePreview);
    });
    pastWeekdayCbs.forEach(cb => cb.addEventListener('change', updateRangePreview));

    // 時刻設定UIの制御
    const updatePastTimeUI = () => {
        const timeContainer = document.getElementById('past-time-container');
        if (!timeContainer || !pastStatusSelect) return;
        const needsTime = pastStatusSelect.value === '出席' || pastStatusSelect.value === '遅刻';
        timeContainer.style.display = needsTime ? 'block' : 'none';
        if (pastManualTimeInputs && pastUseRuleTimeCb) {
            pastManualTimeInputs.style.display = pastUseRuleTimeCb.checked ? 'none' : 'flex';
        }
    };
    if (pastStatusSelect) {
        pastStatusSelect.addEventListener('change', () => {
            if (pastStatusSelect.value === '遅刻' && pastUseRuleTimeCb) {
                pastUseRuleTimeCb.checked = false;
            } else if (pastStatusSelect.value === '出席' && pastUseRuleTimeCb) {
                pastUseRuleTimeCb.checked = true;
            }
            updatePastTimeUI();
        });
    }
    pastUseRuleTimeCb?.addEventListener('change', updatePastTimeUI);
    updatePastTimeUI();

    // 既存記録の表示フォーマット用ヘルパー
    const formatExistingBadge = (rec) => {
        if (!rec || !rec.status) {
            return '<span style="font-size: 0.78rem; padding: 2px 6px; border-radius: 4px; background: #F3F4F6; color: #6B7280;">記録なし</span>';
        }
        if (rec.status === '出席') {
            const timeTxt = rec.attendTime ? ` ${rec.attendTime}〜${rec.leaveTime || ''}` : '';
            return `<span style="font-size: 0.78rem; padding: 2px 6px; border-radius: 4px; background: #D1FAE5; color: #065F46;">出席${escapeHtml(timeTxt)}</span>`;
        }
        if (rec.status === '遅刻') {
            const timeTxt = rec.attendTime ? ` ${rec.attendTime}〜${rec.leaveTime || ''}` : '';
            return `<span style="font-size: 0.78rem; padding: 2px 6px; border-radius: 4px; background: #FFEDD5; color: #9A3412;">遅刻${escapeHtml(timeTxt)}</span>`;
        }
        if (rec.status === '欠席') {
            return '<span style="font-size: 0.78rem; padding: 2px 6px; border-radius: 4px; background: #FEE2E2; color: #991B1B;">欠席</span>';
        }
        return `<span style="font-size: 0.78rem; padding: 2px 6px; border-radius: 4px; background: #E5E7EB; color: #374151;">${escapeHtml(rec.status)}</span>`;
    };

    const fetchExistingSummary = ({ startDate, endDate, memberId }) => {
        return new Promise((resolve) => {
            const adminPassword = (adminPasswordInput && adminPasswordInput.value) || sessionStorage.getItem('adminPassword') || '';
            if (!adminPassword) {
                resolve({ authed: false, summary: {} });
                return;
            }
            socket.emit('getPastAttendanceRange', { adminPassword, startDate, endDate, memberId }, (res) => {
                if (res && res.success) {
                    resolve({ authed: true, summary: res.summary || {} });
                } else {
                    resolve({ authed: false, summary: {} });
                }
            });
        });
    };

    // モード2・モード3のデフォルト日付セット
    const todayLocal = formatLocalYmd(new Date());
    const weekAgoDate = new Date();
    weekAgoDate.setDate(weekAgoDate.getDate() - 6);
    const weekAgoLocal = formatLocalYmd(weekAgoDate);

    const mdStartInput = document.getElementById('past-md-start-date');
    const mdEndInput = document.getElementById('past-md-end-date');
    const mdRowsContainer = document.getElementById('past-md-rows');
    const mdToolbar = document.getElementById('past-md-toolbar');
    const mdAuthNote = document.getElementById('past-md-auth-note');
    if (mdStartInput && !mdStartInput.value) mdStartInput.value = weekAgoLocal;
    if (mdEndInput && !mdEndInput.value) mdEndInput.value = todayLocal;

    async function renderMemberDaysTable() {
        const memberId = pastMemberSelect ? pastMemberSelect.value : '';
        const startVal = mdStartInput ? mdStartInput.value : '';
        const endVal = mdEndInput ? mdEndInput.value : '';
        if (!memberId) {
            showAlert('エラー', '対象部員を選択してください。', 'error');
            return;
        }
        if (!startVal || !endVal) {
            showAlert('エラー', '開始日と終了日を指定してください。', 'error');
            return;
        }
        const dates = getFilteredDatesInRange(startVal, endVal, false, null);
        if (dates === null) {
            showAlert('エラー', '終了日は開始日以降にしてください。', 'error');
            return;
        }
        if (dates.length > 62) {
            showAlert('エラー', '日別表は一度に62日（約2ヶ月）まで表示できます。長期間の一括登録は「期間・複数人で一括入力」タブをご利用ください。', 'error');
            return;
        }

        const { authed, summary } = await fetchExistingSummary({ startDate: startVal, endDate: endVal, memberId });
        if (mdAuthNote) {
            mdAuthNote.textContent = authed ? '' : '※ 現在の記録を表示するには上の管理用パスワードを入力して再表示してください';
        }

        mdRowsContainer.innerHTML = '';
        dates.forEach(ymd => {
            const info = getDateRuleInfo(ymd);
            const rec = summary[`${memberId}_${ymd}`];
            const row = document.createElement('div');
            row.className = 'past-md-row';
            row.dataset.date = ymd;
            row.dataset.memberId = memberId;
            row.dataset.isRest = info.isRestDay ? '1' : '0';
            row.style.cssText = `display: flex; gap: 8px; align-items: center; padding: 8px 10px; border-bottom: 1px solid #f1f5f9; flex-wrap: wrap; background: ${info.isRestDay ? '#fafafa' : '#fff'};`;

            row.innerHTML = `
                <div style="min-width: 135px; font-weight: 600; font-size: 0.9rem;">
                    ${escapeHtml(ymd)} (${escapeHtml(info.dowName)})
                    <div style="font-size: 0.75rem; color: #64748b; font-weight: normal;">${escapeHtml(info.ruleLabel)}</div>
                </div>
                <div style="min-width: 110px;">
                    ${authed ? formatExistingBadge(rec) : '<span style="font-size:0.75rem;color:#9ca3af;">-</span>'}
                </div>
                <select class="past-row-status" style="width: auto; min-width: 120px; padding: 6px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.9rem;">
                    <option value="">変更なし</option>
                    <option value="出席">出席</option>
                    <option value="遅刻">遅刻</option>
                    <option value="欠席">欠席</option>
                    <option value="消去">記録消去</option>
                </select>
                <div class="past-row-times" style="display: none; align-items: center; gap: 4px;">
                    <input type="time" class="past-row-start" value="${escapeHtml(info.defaultStart)}" style="padding: 4px 6px; border: 1px solid #d1d5db; border-radius: 4px; font-size: 0.85rem;">
                    <span>〜</span>
                    <input type="time" class="past-row-end" value="${escapeHtml(info.defaultEnd)}" style="padding: 4px 6px; border: 1px solid #d1d5db; border-radius: 4px; font-size: 0.85rem;">
                </div>
            `;

            const statusSel = row.querySelector('.past-row-status');
            const timesDiv = row.querySelector('.past-row-times');
            statusSel.addEventListener('change', () => {
                const v = statusSel.value;
                timesDiv.style.display = (v === '出席' || v === '遅刻') ? 'flex' : 'none';
                row.style.background = v ? '#EFF6FF' : (info.isRestDay ? '#fafafa' : '#fff');
            });
            mdRowsContainer.appendChild(row);
        });

        mdRowsContainer.style.display = 'block';
        if (mdToolbar) mdToolbar.style.display = 'flex';
    }

    document.getElementById('past-md-load-btn')?.addEventListener('click', () => renderMemberDaysTable());
    document.getElementById('past-md-fill-attend')?.addEventListener('click', () => {
        document.querySelectorAll('.past-md-row').forEach(row => {
            if (row.dataset.isRest === '1') return;
            const sel = row.querySelector('.past-row-status');
            sel.value = '出席';
            sel.dispatchEvent(new Event('change'));
        });
    });
    document.getElementById('past-md-reset-rows')?.addEventListener('click', () => {
        document.querySelectorAll('.past-md-row').forEach(row => {
            const sel = row.querySelector('.past-row-status');
            sel.value = '';
            sel.dispatchEvent(new Event('change'));
        });
    });

    // モード3: 日付ごとに全員まとめて入力
    const dmTargetDateInput = document.getElementById('past-dm-target-date');
    const dmRowsContainer = document.getElementById('past-dm-rows');
    const dmToolbar = document.getElementById('past-dm-toolbar');
    const dmAuthNote = document.getElementById('past-dm-auth-note');
    if (dmTargetDateInput && !dmTargetDateInput.value) dmTargetDateInput.value = todayLocal;

    async function renderDateMembersTable() {
        const targetDate = dmTargetDateInput ? dmTargetDateInput.value : '';
        if (!targetDate) {
            showAlert('エラー', '対象日を選択してください。', 'error');
            return;
        }
        const info = getDateRuleInfo(targetDate);
        const { authed, summary } = await fetchExistingSummary({ startDate: targetDate, endDate: targetDate });
        if (dmAuthNote) {
            dmAuthNote.textContent = authed ? `対象日設定: ${info.ruleLabel}` : `対象日設定: ${info.ruleLabel} ※ 既存記録表示には上の管理用パスワード入力後に再表示してください`;
        }

        dmRowsContainer.innerHTML = '';
        cachedMembers.forEach(m => {
            const rec = summary[`${m.id}_${targetDate}`];
            const row = document.createElement('div');
            row.className = 'past-dm-row';
            row.dataset.date = targetDate;
            row.dataset.memberId = m.id;
            row.style.cssText = 'display: flex; gap: 8px; align-items: center; padding: 8px 10px; border-bottom: 1px solid #f1f5f9; flex-wrap: wrap; background: #fff;';

            row.innerHTML = `
                <div style="min-width: 145px; font-weight: 600; font-size: 0.9rem;">
                    ${escapeHtml(m.name)}
                    <span style="font-size: 0.75rem; color: #64748b; font-weight: normal;">(${escapeHtml(m.team || '共通')})</span>
                </div>
                <div style="min-width: 110px;">
                    ${authed ? formatExistingBadge(rec) : '<span style="font-size:0.75rem;color:#9ca3af;">-</span>'}
                </div>
                <select class="past-row-status" style="width: auto; min-width: 120px; padding: 6px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.9rem;">
                    <option value="">変更なし</option>
                    <option value="出席">出席</option>
                    <option value="遅刻">遅刻</option>
                    <option value="欠席">欠席</option>
                    <option value="消去">記録消去</option>
                </select>
                <div class="past-row-times" style="display: none; align-items: center; gap: 4px;">
                    <input type="time" class="past-row-start" value="${escapeHtml(info.defaultStart)}" style="padding: 4px 6px; border: 1px solid #d1d5db; border-radius: 4px; font-size: 0.85rem;">
                    <span>〜</span>
                    <input type="time" class="past-row-end" value="${escapeHtml(info.defaultEnd)}" style="padding: 4px 6px; border: 1px solid #d1d5db; border-radius: 4px; font-size: 0.85rem;">
                </div>
            `;

            const statusSel = row.querySelector('.past-row-status');
            const timesDiv = row.querySelector('.past-row-times');
            statusSel.addEventListener('change', () => {
                const v = statusSel.value;
                timesDiv.style.display = (v === '出席' || v === '遅刻') ? 'flex' : 'none';
                row.style.background = v ? '#EFF6FF' : '#fff';
            });
            dmRowsContainer.appendChild(row);
        });

        dmRowsContainer.style.display = 'block';
        if (dmToolbar) dmToolbar.style.display = 'flex';
    }

    document.getElementById('past-dm-load-btn')?.addEventListener('click', () => renderDateMembersTable());
    document.getElementById('past-dm-fill-attend')?.addEventListener('click', () => {
        document.querySelectorAll('.past-dm-row').forEach(row => {
            const sel = row.querySelector('.past-row-status');
            sel.value = '出席';
            sel.dispatchEvent(new Event('change'));
        });
    });
    document.getElementById('past-dm-reset-rows')?.addEventListener('click', () => {
        document.querySelectorAll('.past-dm-row').forEach(row => {
            const sel = row.querySelector('.past-row-status');
            sel.value = '';
            sel.dispatchEvent(new Event('change'));
        });
    });

    // 例外日程更新時にもプレビューを最新化
    socket.on('settingsUpdated', (newSettings) => {
        currentWeekdayDates = newSettings.weekdayDates || [];
        currentHolidayDates = newSettings.holidayDates || [];
        currentOffDates = newSettings.offDates || [];
        currentCustomDates = newSettings.customDates || {};
        currentCustomRatePeriod = newSettings.customRatePeriod || null;
        renderCustomRatePeriod();
        renderPastCalendar();
        updateRangePreview();
    });

    if (overridePastForm) {
        overridePastForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const adminPassword = (adminPasswordInput && adminPasswordInput.value) || sessionStorage.getItem('adminPassword') || '';
            if (!adminPassword) {
                showAlert('エラー', 'ページ上部の管理用パスワードを入力してください。', 'error');
                adminPasswordInput?.focus();
                return;
            }

            let entries = [];
            let confirmMsg = '';

            if (activePastMode === 'range') {
                const memberIds = Array.from(document.querySelectorAll('.past-member-cb:checked')).map(cb => cb.value);
                if (memberIds.length === 0) {
                    showAlert('エラー', '対象部員を1名以上選択してください。', 'error');
                    return;
                }

                let dates = [];
                if (activeDateMethod === 'calendar') {
                    dates = Array.from(selectedCalendarDates).sort();
                    if (dates.length === 0) {
                        showAlert('エラー', 'カレンダーから対象日を1日以上選択してください。', 'error');
                        return;
                    }
                } else {
                    const startVal = pastStartDateInput.value;
                    const endVal = pastEndDateInput.value;
                    if (!startVal) {
                        showAlert('エラー', '開始日を選択してください。', 'error');
                        return;
                    }
                    const skipOff = pastSkipOffDaysCb.checked;
                    const allowedWeekdays = new Set(
                        Array.from(pastWeekdayCbs).filter(cb => cb.checked).map(cb => parseInt(cb.value, 10))
                    );
                    dates = getFilteredDatesInRange(startVal, endVal, skipOff, allowedWeekdays);
                    if (dates === null) {
                        showAlert('エラー', '終了日は開始日以降にしてください。', 'error');
                        return;
                    }
                    if (dates.length === 0) {
                        showAlert('エラー', '条件に一致する対象日が0日です（曜日や休養日除外設定をご確認ください）。', 'error');
                        return;
                    }
                }

                const status = pastStatusSelect.value;
                const useRuleTime = pastUseRuleTimeCb ? pastUseRuleTimeCb.checked : false;
                const startTimeStr = pastStartTimeInput ? pastStartTimeInput.value : '16:30';
                const endTimeStr = pastEndTimeInput ? pastEndTimeInput.value : '18:30';

                memberIds.forEach(memberId => {
                    dates.forEach(targetDate => {
                        entries.push({
                            memberId,
                            targetDate,
                            newStatus: status,
                            useRuleTime,
                            customStartTimeStr: startTimeStr,
                            customEndTimeStr: endTimeStr
                        });
                    });
                });

                confirmMsg = `${memberIds.length}名 × ${dates.length}日（計${entries.length}件）を「${status}」で上書き登録しますか？\n（対象日の既存記録は置き換えられます）`;
            } else {
                const rowSelector = activePastMode === 'member-days' ? '.past-md-row' : '.past-dm-row';
                document.querySelectorAll(rowSelector).forEach(row => {
                    const newStatus = row.querySelector('.past-row-status').value;
                    if (!newStatus) return;
                    const startTimeStr = row.querySelector('.past-row-start').value;
                    const endTimeStr = row.querySelector('.past-row-end').value;
                    entries.push({
                        memberId: row.dataset.memberId,
                        targetDate: row.dataset.date,
                        newStatus,
                        useRuleTime: false,
                        customStartTimeStr: startTimeStr,
                        customEndTimeStr: endTimeStr
                    });
                });

                if (entries.length === 0) {
                    showAlert('エラー', '変更が設定されている行がありません（「変更なし」以外を1件以上選択してください）。', 'error');
                    return;
                }
                confirmMsg = `設定した ${entries.length}件 の出欠記録を一括で上書き登録しますか？\n（この操作は取り消せません）`;
            }

            if (entries.length > 3000) {
                showAlert('エラー', '一度に処理できる件数は3000件までです。', 'error');
                return;
            }

            if (!confirm(confirmMsg)) {
                return;
            }

            socket.emit('overridePastAttendanceBulk', { adminPassword, entries }, (res) => {
                if (res && res.success) {
                    showAlert('成功', `${res.appliedCount}件の過去の出欠状況を一括上書きしました！カレンダーをご確認ください。`, 'success');
                    if (activePastMode === 'member-days') {
                        renderMemberDaysTable();
                    } else if (activePastMode === 'date-members') {
                        renderDateMembersTable();
                    }
                } else {
                    showAlert('エラー', (res && res.message) || '更新に失敗しました。', 'error');
                }
            });
        });
    }

    // 履歴・状況の全消去処理
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener('click', () => {
            const adminPassword = document.getElementById('admin-password').value;
            if (!adminPassword) {
                showAlert('エラー', '管理用パスワードを入力してください。', 'error');
                return;
            }
            
            if (!confirm('⚠️ 警告\n本当に全ての出欠状況と活動記録（履歴）を完全に消去しますか？\n（この操作は絶対に取り消せません。年度替わり等のリセットのみに使用してください）')) {
                return;
            }
            
            // 念のため二重確認
            if (!confirm('最終確認です。全てのデータが消えます。よろしいですか？')) {
                return;
            }

            socket.emit('clearAllHistory', { adminPassword }, (response) => {
                if (response.success) {
                    showAlert('成功', '全ての活動記録とステータスを初期化しました。', 'success');
                    setTimeout(() => window.location.reload(), 1500);
                } else {
                    showAlert('エラー', response.message || '消去に失敗しました。', 'error');
                }
            });
        });
    }

    function showAlert(title, message, type) {
        alertBox.textContent = `[${title}] ${message}`;
        alertBox.className = `alert ${type}`;
        alertBox.classList.remove('hidden');
        setTimeout(() => {
            alertBox.classList.add('hidden');
        }, 5000);
    }
});
