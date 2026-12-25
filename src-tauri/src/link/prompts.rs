//! What the system's biometric sheet says. The title comes from this table, picked by the verb
//! being signed and the app's language, never from text the page hands over: a page that is not
//! what it should be cannot make a destructive act look harmless. The page's own line (names,
//! the first words of what was typed) only goes under it as a subtitle.

/// The languages the app speaks, in the catalogs' order.
const CODES: [&str; 7] = ["en", "tr", "de", "es", "ru", "ja", "zh-Hans"];

/// `verb`, then its title in `CODES` order.
type Row = (&'static str, [&'static str; 7]);

const GENERIC: [&str; 7] = ["Confirm with Pitwall", "Pitwall ile onayla", "Mit Pitwall bestätigen", "Confirmar con Pitwall", "Подтвердить в Pitwall", "Pitwall で確認", "在 Pitwall 中确认"];

const TABLE: &[Row] = &[
    ("wait.answer", ["Answer the agent's dialog", "Ajanın diyaloğunu yanıtla", "Dialog des Agenten beantworten", "Responder al diálogo del agente", "Ответить на диалог агента", "エージェントのダイアログに答える", "回答智能体的对话框"]),
    ("question.answer", ["Answer the agent's question", "Ajanın sorusunu yanıtla", "Frage des Agenten beantworten", "Responder a la pregunta del agente", "Ответить на вопрос агента", "エージェントの質問に答える", "回答智能体的问题"]),
    ("chat.answer", ["Answer the chat's request", "Sohbetin isteğini yanıtla", "Anfrage des Chats beantworten", "Responder a la solicitud del chat", "Ответить на запрос чата", "チャットの要求に答える", "回答聊天的请求"]),
    ("session.seen", ["Mark as seen", "Görüldü say", "Als gesehen markieren", "Marcar como visto", "Отметить как просмотренное", "確認済みにする", "标为已看"]),
    ("session.reply", ["Reply to the agent", "Ajana yanıt yaz", "Dem Agenten antworten", "Responder al agente", "Ответить агенту", "エージェントに返信する", "回复智能体"]),
    ("card.done", ["Move the card to Done", "Kartı Bitti'ye taşı", "Karte nach Erledigt verschieben", "Mover la tarjeta a Hecho", "Переместить карточку в «Готово»", "カードを完了に移す", "将卡片移到已完成"]),
    ("card.add", ["Add a card", "Kart ekle", "Karte hinzufügen", "Añadir una tarjeta", "Добавить карточку", "カードを追加する", "添加卡片"]),
    ("card.give", ["Give the card to the agent", "Kartı ajana ver", "Karte dem Agenten geben", "Dar la tarjeta al agente", "Передать карточку агенту", "カードをエージェントに渡す", "把卡片交给智能体"]),
    ("run.give", ["Give the red run to the agent", "Kırmızı koşuyu ajana ver", "Den roten Lauf dem Agenten geben", "Dar la ejecución roja al agente", "Передать красный запуск агенту", "赤い実行をエージェントに渡す", "把失败的运行交给智能体"]),
    ("canvas.send", ["Send your decisions to the agent", "Kararlarını ajana gönder", "Entscheidungen an den Agenten senden", "Enviar tus decisiones al agente", "Отправить решения агенту", "決めたことをエージェントに送る", "把决定发给智能体"]),
    ("canvas.takeBack", ["Take your answer back", "Yanıtını geri al", "Antwort zurücknehmen", "Retirar tu respuesta", "Отозвать ответ", "回答を取り消す", "撤回回答"]),
    ("canvas.resume", ["Continue the agent's session", "Ajanın oturumunu sürdür", "Sitzung des Agenten fortsetzen", "Continuar la sesión del agente", "Продолжить сессию агента", "エージェントのセッションを再開する", "继续智能体的会话"]),
    ("server.start", ["Start the server", "Sunucuyu başlat", "Server starten", "Iniciar el servidor", "Запустить сервер", "サーバーを起動する", "启动服务器"]),
    ("server.stop", ["Stop the server", "Sunucuyu durdur", "Server stoppen", "Detener el servidor", "Остановить сервер", "サーバーを停止する", "停止服务器"]),
    ("server.restart", ["Restart the server", "Sunucuyu yeniden başlat", "Server neu starten", "Reiniciar el servidor", "Перезапустить сервер", "サーバーを再起動する", "重启服务器"]),
    ("command.run", ["Run a command", "Komut çalıştır", "Befehl ausführen", "Ejecutar un comando", "Выполнить команду", "コマンドを実行する", "运行命令"]),
    ("command.stop", ["Stop a command", "Komutu durdur", "Befehl stoppen", "Detener un comando", "Остановить команду", "コマンドを停止する", "停止命令"]),
    ("lap.pause", ["Pause or resume a job", "Bir işi duraklat ya da sürdür", "Job pausieren oder fortsetzen", "Pausar o reanudar un trabajo", "Приостановить или возобновить задание", "ジョブを一時停止または再開する", "暂停或恢复任务"]),
    ("lap.resume", ["Resume a job", "Bir işi sürdür", "Job fortsetzen", "Reanudar un trabajo", "Возобновить задание", "ジョブを再開する", "恢复任务"]),
    ("lap.run", ["Run a job now", "Bir işi şimdi çalıştır", "Job jetzt ausführen", "Ejecutar un trabajo ahora", "Запустить задание сейчас", "ジョブを今すぐ実行する", "立即运行任务"]),
    ("delta.send", ["Send a message to Delta", "Delta'ya mesaj gönder", "Nachricht an Delta senden", "Enviar un mensaje a Delta", "Отправить сообщение Delta", "Delta にメッセージを送る", "向 Delta 发送消息"]),
    ("delta.answer", ["Let Delta carry out acts", "Delta'nın işlerini yapmasına izin ver", "Delta Aktionen ausführen lassen", "Dejar que Delta haga acciones", "Разрешить Delta выполнить действия", "Delta の操作を実行させる", "让 Delta 执行操作"]),
    ("push.set", ["Change this phone's notices", "Bu telefonun bildirimlerini değiştir", "Hinweise dieses Telefons ändern", "Cambiar los avisos de este teléfono", "Изменить уведомления этого телефона", "この電話の通知を変更する", "更改这部手机的通知"]),
    ("news.set", ["Change the names on the lock screen", "Kilit ekranındaki adları değiştir", "Namen auf dem Sperrbildschirm ändern", "Cambiar los nombres en la pantalla de bloqueo", "Изменить имена на экране блокировки", "ロック画面の名前表示を変更する", "更改锁屏上的名称"]),
    ("quiet.set", ["Change quiet mode", "Sessiz kipi değiştir", "Ruhemodus ändern", "Cambiar el modo silencioso", "Изменить тихий режим", "サイレントモードを変更する", "更改静音模式"]),
    ("unpair", ["Remove the pairing", "Eşleşmeyi kaldır", "Kopplung entfernen", "Quitar el emparejamiento", "Удалить сопряжение", "ペアリングを解除する", "移除配对"]),
    ("tab.write", ["Turn on writing to a tab", "Sekmeye yazmayı aç", "Schreiben in einen Tab einschalten", "Activar la escritura en una pestaña", "Включить ввод во вкладку", "タブへの書き込みを有効にする", "开启向标签页输入"]),
    ("tab.new", ["Open a new tab", "Yeni sekme aç", "Neuen Tab öffnen", "Abrir una pestaña nueva", "Открыть новую вкладку", "新しいタブを開く", "打开新标签页"]),
    ("tab.resume", ["Open a past session", "Geçmiş oturumu aç", "Frühere Sitzung öffnen", "Abrir una sesión anterior", "Открыть прошлую сессию", "過去のセッションを開く", "打开以往的会话"]),
    ("tab.close", ["Close a tab", "Sekmeyi kapat", "Tab schließen", "Cerrar una pestaña", "Закрыть вкладку", "タブを閉じる", "关闭标签页"]),
    ("tab.rename", ["Rename a tab", "Sekmeyi yeniden adlandır", "Tab umbenennen", "Renombrar una pestaña", "Переименовать вкладку", "タブの名前を変える", "重命名标签页"]),
    ("tab.pin", ["Pin or unpin a tab", "Sekmeyi sabitle ya da çöz", "Tab anheften oder lösen", "Fijar o soltar una pestaña", "Закрепить или открепить вкладку", "タブを固定または解除する", "固定或取消固定标签页"]),
];

/// The sheet shown while the pairing key unlocks the connection.
const CONNECT: [&str; 7] = ["Connect to Pitwall", "Pitwall'a bağlan", "Mit Pitwall verbinden", "Conectar con Pitwall", "Подключиться к Pitwall", "Pitwall に接続する", "连接到 Pitwall"];

/// The sheet that opens the app's lock.
const UNLOCK: [&str; 7] = ["Unlock Pitwall", "Pitwall'un kilidini aç", "Pitwall entsperren", "Desbloquear Pitwall", "Разблокировать Pitwall", "Pitwall のロックを解除", "解锁 Pitwall"];

fn at(code: &str) -> usize {
    CODES.iter().position(|each| *each == code).unwrap_or(0)
}

/// The app's language as a code of `CODES`: anything else is English.
pub fn language(code: &str) -> &'static str {
    CODES[at(code)]
}

/// The title of the sheet that signs `verb` in `code`'s language.
pub fn title(verb: &str, code: &str) -> &'static str {
    let row = TABLE.iter().find(|(name, _)| *name == verb).map_or(&GENERIC, |(_, titles)| titles);
    row[at(code)]
}

pub fn connect(code: &str) -> &'static str {
    CONNECT[at(code)]
}

pub fn unlock(code: &str) -> &'static str {
    UNLOCK[at(code)]
}

/// The page's own line, as a single plain line of 120 characters at most.
pub fn subtitle(text: &str) -> String {
    let line: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    let line = line.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.chars().count() <= 120 {
        line
    } else {
        format!("{}…", line.chars().take(119).collect::<String>())
    }
}
