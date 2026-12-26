const globalSocket = io();

// サーバーからの強制リロード命令
globalSocket.on('forceReload', () => {
    window.location.reload();
});

document.addEventListener('DOMContentLoaded', () => {
    const isEmbed = (window.self !== window.top) || new URLSearchParams(window.location.search).has('embed');
    if (isEmbed && document.body) {
        document.body.classList.add('in-iframe');
    }

    const socket = io();
    const gridContainer = document.getElementById('members-grid');

    // 時計の更新
    function updateClock() {
        const now = new Date();
        const timeString = now.toLocaleTimeString('ja-JP', { hour12: false });
        document.getElementById('clock').textContent = timeString;
    }
    setInterval(updateClock, 1000);
    updateClock();

    let latestRatesMap = {};

    function renderRatesIntoElement(ratesEl, rates) {
        if (!ratesEl) return;
        ratesEl.innerHTML = '';
        if (!rates || !rates.total) return;

        const totalSpan = document.createElement('span');
        const totalTxt = (rates.total.rate !== null && rates.total.rate !== undefined)
            ? `${rates.total.rate.toFixed(1)}%`
            : '-%';
        totalSpan.textContent = `累計 ${totalTxt}`;
        ratesEl.appendChild(totalSpan);

        const tooltipParts = [
            `累計(${rates.total.startDate}〜${rates.total.endDate}): 出席${rates.total.attendDays}日 / 活動日${rates.total.totalActivityDays}日`
        ];

        if (rates.custom) {
            const c = rates.custom;
            const customSpan = document.createElement('span');
            customSpan.style.color = '#4338CA';
            const customTxt = (c.rate !== null && c.rate !== undefined) ? `${c.rate.toFixed(1)}%` : '-%';
            const shortTitle = (c.title || '指定期間');
            customSpan.textContent = `/ ${shortTitle} ${customTxt}`;
            ratesEl.appendChild(customSpan);

            const periodTxt = c.endDate ? `${c.startDate}〜${c.endDate}` : `${c.startDate}〜本日`;
            const detailTxt = (c.totalActivityDays !== undefined)
                ? `出席${c.attendDays}日 / 活動日${c.totalActivityDays}日`
                : '集計対象外';
            tooltipParts.push(`${shortTitle}(${periodTxt}): ${detailTxt}`);
        }

        ratesEl.title = tooltipParts.join('\n');
    }

    function refreshAllBoardRates() {
        fetch('/api/attendance-rates')
            .then(r => r.json())
            .then(data => {
                latestRatesMap = (data && data.ratesByMemberId) ? data.ratesByMemberId : {};
                Object.entries(latestRatesMap).forEach(([memberId, rates]) => {
                    const card = document.getElementById(`member-${memberId}`);
                    if (card) {
                        renderRatesIntoElement(card.querySelector('.member-rates'), rates);
                    }
                });
            })
            .catch(() => {});
    }

    // メンバーリストの初回取得と描画
    Promise.all([
        fetch('/api/members').then(response => response.json()),
        fetch('/api/attendance-rates').then(response => response.json()).catch(() => ({ ratesByMemberId: {} }))
    ])
        .then(([members, rateData]) => {
            latestRatesMap = (rateData && rateData.ratesByMemberId) ? rateData.ratesByMemberId : {};
            const targetTeam = window.currentTeamView || 'ALL';
            gridContainer.innerHTML = ''; // Loadingテキストを消す
            members.forEach(member => {
                const mTeam = member.team || '共通';
                // 「ALL」の場合は全員表示、それ以外は現在のタブと一致する人のみ表示する
                if (targetTeam === 'ALL' || targetTeam === mTeam) {
                    const card = createMemberCard(member, latestRatesMap[member.id]);
                    gridContainer.appendChild(card);
                }
            });
        })
        .catch(err => {
            gridContainer.innerHTML = '<div class="alert error">データの読み込みに失敗しました。リロードしてください。</div>';
        });

    // カードのHTML要素を生成
    function createMemberCard(member, rates) {
        const card = document.createElement('div');
        card.className = 'member-card';
        card.id = `member-${member.id}`;
        card.setAttribute('data-status', member.status);

        const updateTimeDisplay = member.lastUpdate ? `${member.lastUpdate} 更新` : '更新履歴なし';
        const attendDisplay = member.attendTime || '-';
        const getLeaveDisplayInfo = (m) => {
            if (m.status === '早退' && m.plannedLeaveTime) {
                return { text: `退席予定: ${m.plannedLeaveTime}`, color: '#DC2626' };
            }
            if ((m.status === '出席' || m.status === '遅刻') && m.plannedLeaveTime) {
                return { text: `退席予定: ${m.plannedLeaveTime}`, color: '#D97706' };
            }
            return { text: `退席: ${m.leaveTime || '-'}`, color: '#555' };
        };
        const leaveInfo = getLeaveDisplayInfo(member);

        const showReason = (member.status === '欠席' || member.status === '遅刻' || member.status === '一時外出' || member.status === '早退') && member.reason;
        const reasonHtml = showReason 
            ? `<div class="member-reason" style="font-size:0.85rem; color:#d97706; margin-top:5px; margin-bottom:12px; padding:8px 10px; background:#fef3c7; border-radius:6px; text-align:left; line-height:1.5; word-break:break-word; display:flex; gap:6px;">
                 <span class="reason-label" style="font-weight:bold; flex-shrink:0;">${member.status === '一時外出' ? '用件/行先:' : '理由:'}</span>
                 <span class="reason-text" style="flex-grow:1;">${member.reason}</span>
               </div>` 
            : `<div class="member-reason" style="display:none; font-size:0.85rem; color:#d97706; margin-top:5px; margin-bottom:12px; padding:8px 10px; background:#fef3c7; border-radius:6px; text-align:left; line-height:1.5; word-break:break-word; gap:6px;">
                 <span class="reason-label" style="font-weight:bold; flex-shrink:0;"></span>
                 <span class="reason-text" style="flex-grow:1;"></span>
               </div>`;

        card.innerHTML = `
            <div class="member-info" style="margin-bottom: 8px;">
                <div class="member-name">${member.name}</div>
                <div class="member-status-group">
                    <div class="member-status">${member.status}</div>
                    <div class="member-location">📍 ${member.location}</div>
                </div>
            </div>
            ${reasonHtml}
            <div style="font-size: 0.85rem; color: #555; margin-top: auto; padding-top: 8px; border-top: 1px dashed #ccc; display: flex; justify-content: space-between; font-weight: bold;">
                <span class="member-attend">出席: ${attendDisplay}</span>
                <span class="member-leave" style="color: ${leaveInfo.color};">${leaveInfo.text}</span>
            </div>
            <div class="member-rates" style="font-size: 0.72rem; color: #6B7280; margin-top: 4px; display: flex; justify-content: flex-end; gap: 6px; flex-wrap: wrap;"></div>
            <div class="member-update" id="update-time-${member.id}">${updateTimeDisplay}</div>
        `;

        renderRatesIntoElement(card.querySelector('.member-rates'), rates);

        return card;
    }

    // Socket: 誰かのステータスが更新された時のイベント
    socket.on('statusChanged', (member) => {
        const targetTeam = window.currentTeamView || 'ALL';
        const mTeam = member.team || '共通';
        
        const card = document.getElementById(`member-${member.id}`);
        if (card) {
            // UI更新
            card.setAttribute('data-status', member.status);
            card.querySelector('.member-status').textContent = member.status;
            card.querySelector('.member-location').textContent = `📍 ${member.location}`;
            card.querySelector('.member-update').textContent = `${member.lastUpdate} 更新`;
            
            card.querySelector('.member-attend').textContent = `出席: ${member.attendTime || '-'}`;
            const leaveEl = card.querySelector('.member-leave');
            if (member.status === '早退' && member.plannedLeaveTime) {
                leaveEl.textContent = `退席予定: ${member.plannedLeaveTime}`;
                leaveEl.style.color = '#DC2626';
            } else if ((member.status === '出席' || member.status === '遅刻') && member.plannedLeaveTime) {
                leaveEl.textContent = `退席予定: ${member.plannedLeaveTime}`;
                leaveEl.style.color = '#D97706';
            } else {
                leaveEl.textContent = `退席: ${member.leaveTime || '-'}`;
                leaveEl.style.color = '#555';
            }

            if (member.attendanceRates) {
                latestRatesMap[member.id] = member.attendanceRates;
                renderRatesIntoElement(card.querySelector('.member-rates'), member.attendanceRates);
            }

            // 理由の表示更新
            const reasonEl = card.querySelector('.member-reason');
            if (reasonEl) {
                if ((member.status === '欠席' || member.status === '遅刻' || member.status === '一時外出' || member.status === '早退') && member.reason) {
                    reasonEl.style.display = 'flex';
                    reasonEl.querySelector('.reason-label').textContent = member.status === '一時外出' ? '用件/行先:' : '理由:';
                    reasonEl.querySelector('.reason-text').textContent = member.reason;
                } else {
                    reasonEl.style.display = 'none';
                    reasonEl.querySelector('.reason-text').textContent = '';
                }
            }

            // アニメーションを再適用（一度外して付け直す）
            card.classList.remove('highlight');
            void card.offsetWidth; // リフロー強制
            card.classList.add('highlight');
            
            // チーム変更でフィルタ外になった場合は隠す・現れた場合はリロード
            if (targetTeam !== 'ALL' && targetTeam !== mTeam) {
                card.style.display = 'none';
            } else {
                card.style.display = 'flex'; // またはblock
            }
        } else {
            // 新規メンバーかもしれないし、チーム変更で対象に入っただけかもしれないのでリロードさせる
            if (targetTeam === 'ALL' || targetTeam === mTeam) {
                location.reload();
            }
        }
    });

    // 履歴または設定が更新されたら各カードの出席率を再取得して反映
    socket.on('historyUpdated', refreshAllBoardRates);
    socket.on('settingsUpdated', refreshAllBoardRates);

    // メンバーリスト自体が変更されたら全リロード
    socket.on('memberListUpdated', () => {
        location.reload();
    });
});
