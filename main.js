const codeInput = document.getElementById('codeInput');
const runBtn = document.getElementById('runBtn');
const outputConsole = document.getElementById('outputConsole');

// ฟังก์ชันพิมพ์ลงหน้าจอ Terminal
function printToConsole(text) {
    outputConsole.innerHTML += text;
    outputConsole.scrollTop = outputConsole.scrollHeight; 
}

// ฟังก์ชันรับ Input จากผู้ใช้ผ่าน Browser Prompt
async function getUserInput(message) {
    return new Promise((resolve) => {
        setTimeout(() => {
            let answer = prompt(message);
            resolve(answer || "");
        }, 50); // ดีเลย์นิดหน่อยให้ UI อัปเดตทัน
    });
}

// สร้างออบเจกต์ของภาษา STAFE
const stafe = new StafeInterpreter(printToConsole, getUserInput);

// สั่งทำงานเมื่อกดปุ่ม
runBtn.addEventListener('click', async () => {
    outputConsole.innerHTML = ''; // ล้างหน้าจอเก่า
    const code = codeInput.value;
    await stafe.run(code);
});