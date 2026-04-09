class StafeInterpreter {
    constructor(printCallback, inputCallback) {
        this.variables = {}; 
        this.printCallback = printCallback;
        this.inputCallback = inputCallback;
    }

    async run(code) {
        this.variables = {}; 
        this.printCallback("--- STAFE Program Started ---\n\n");
        
        let lines = code.split('\n')
            .map(line => line.split('#')[0].trim())
            .filter(line => line.length > 0);

        if (lines[0] !== 'start' || lines[lines.length - 1] !== 'end') {
            this.printError("SyntaxError: โปรแกรมต้องเริ่มด้วย 'start' และจบด้วย 'end'");
            return;
        }

        let programBody = lines.slice(1, lines.length - 1);
        
        try {
            await this.executeBlock(programBody);
            this.printCallback("\n--- Program Finished ---");
        } catch (err) {
            this.printError(err.message);
        }
    }

    async executeBlock(lines) {
        let i = 0;
        while (i < lines.length) {
            let line = lines[i];

            if (line.startsWith('set ')) {
                let match = line.match(/^set\s+([a-zA-Z_]\w*(?:\.\w+)?)\s*=\s*(.*)$/);
                if (!match) throw new Error(`SyntaxError: รูปแบบคำสั่ง set ผิดพลาด -> ${line}`);
                
                let varName = match[1];
                let expression = match[2];
                let finalValue;

                if (expression.startsWith('input(')) {
                    let promptText = expression.match(/input\("(.*)"\)/);
                    let msg = promptText ? promptText[1] : "";
                    let userInput = await this.inputCallback(msg);
                    finalValue = isNaN(userInput) ? userInput : parseFloat(userInput);
                } else {
                    finalValue = this.evaluateExpression(expression);
                }

                if (varName.includes('.')) {
                    let [objName, prop] = varName.split('.');
                    if (!this.variables[objName] || typeof this.variables[objName] !== 'object') {
                        throw new Error(`ReferenceError: ไม่พบ Object '${objName}'`);
                    }
                    this.variables[objName][prop] = finalValue;
                } else {
                    this.variables[varName] = finalValue;
                }
            } 
            else if (line.startsWith('print ')) {
                let expression = line.substring(6).trim();
                let result = this.evaluateExpression(expression);
                if (typeof result === 'object') result = JSON.stringify(result);
                this.printCallback(result + "\n");
            }
            else if (line.startsWith('if ')) {
                let condition = line.substring(3).trim();
                let isTrue = this.evaluateCondition(condition);
                let ifBlock = [], elseBlock = [], currentBlock = ifBlock;
                let nestCount = 0;
                i++; 
                while (i < lines.length) {
                    if (lines[i].startsWith('if ') || lines[i].startsWith('while ')) nestCount++;
                    if (lines[i] === 'end' && nestCount === 0) break;
                    if (lines[i] === 'end') nestCount--;
                    if (lines[i] === 'else' && nestCount === 0) currentBlock = elseBlock;
                    else currentBlock.push(lines[i]);
                    i++;
                }
                if (isTrue) await this.executeBlock(ifBlock);
                else if (elseBlock.length > 0) await this.executeBlock(elseBlock);
            }
            else if (line.startsWith('while ')) {
                let condition = line.substring(6).trim();
                let whileBlock = [];
                let nestCount = 0;
                i++;
                while (i < lines.length) {
                    if (lines[i].startsWith('if ') || lines[i].startsWith('while ')) nestCount++;
                    if (lines[i] === 'end' && nestCount === 0) break;
                    if (lines[i] === 'end') nestCount--;
                    whileBlock.push(lines[i]);
                    i++;
                }
                
                let safetyCounter = 0; 
                while (this.evaluateCondition(condition)) {
                    await this.executeBlock(whileBlock);
                    safetyCounter++;
                    if (safetyCounter > 1000) throw new Error("RuntimeError: วนลูปไม่รู้จบ (เกิน 1,000 รอบ)");
                }
            }
            else {
                throw new Error(`SyntaxError: ไม่รู้จักคำสั่ง -> ${line}`);
            }
            i++;
        }
    }

    evaluateExpression(expr) {
        expr = expr.trim();
        
        // ตรวจจับ Object
        if (expr.startsWith('{') && expr.endsWith('}')) {
            let objStr = expr.substring(1, expr.length - 1).trim();
            let obj = {};
            if (objStr.length > 0) {
                let pairs = objStr.split(',');
                for (let pair of pairs) {
                    let [k, v] = pair.split(':').map(s => s.trim());
                    k = k.replace(/"/g, ''); 
                    obj[k] = this.getValue(v);
                }
            }
            return obj;
        }

        // --- แก้บั๊กตรงนี้ (ใช้ Regex ดึงดัชนีให้ถูกต้อง) ---
        let strMap = [];
        let safeExpr = expr.replace(/"([^"]*)"/g, (match) => {
            strMap.push(match);
            return `__STR${strMap.length - 1}__`;
        });

        let tokens = safeExpr.split(/([+\-*/%])/).map(t => t.trim()).filter(t => t);
        
        if (tokens.length === 1) {
            let t = tokens[0];
            if (t.startsWith('__STR')) t = strMap[parseInt(t.match(/\d+/)[0])];
            return this.getValue(t);
        }

        let evalStr = "";
        for (let t of tokens) {
            if (['+', '-', '*', '/', '%'].includes(t)) {
                evalStr += t;
            } else {
                if (t.startsWith('__STR')) t = strMap[parseInt(t.match(/\d+/)[0])];
                let v = this.getValue(t);
                evalStr += (typeof v === 'string') ? `"${v}"` : v;
            }
        }
        
        try {
            return new Function('return ' + evalStr)();
        } catch (e) {
            return evalStr;
        }
    }

    evaluateCondition(cond) {
        let parts = cond.split(' ');
        if (parts.length >= 3) {
            let left = this.getValue(parts[0]);
            let op = parts[1];
            let right = this.getValue(parts[2]);

            switch(op) {
                case '>=': return left >= right;
                case '<=': return left <= right;
                case '>': return left > right;
                case '<': return left < right;
                case '==': return left == right;
                case '!=': return left != right;
                default: throw new Error(`Operator ไม่ถูกต้อง -> ${op}`);
            }
        }
        throw new Error(`Condition ไม่ถูกต้อง -> ${cond}`);
    }

    getValue(val) {
        if (!val && val !== 0 && val !== "") return null;
        if (val.startsWith('"') && val.endsWith('"')) return val.substring(1, val.length - 1);
        if (val === 'true') return true;
        if (val === 'false') return false;
        if (!isNaN(val)) return parseFloat(val);

        if (val.includes('.')) {
            let [objName, propName] = val.split('.');
            if (this.variables[objName] && typeof this.variables[objName] === 'object') {
                return this.variables[objName][propName];
            }
            throw new Error(`ReferenceError: ไม่พบ Property -> ${val}`);
        }

        if (this.variables.hasOwnProperty(val)) return this.variables[val];

        throw new Error(`ReferenceError: ไม่พบตัวแปร -> ${val}`);
    }

    printError(msg) {
        this.printCallback(`<span class="error">${msg}</span>\n`);
    }
}