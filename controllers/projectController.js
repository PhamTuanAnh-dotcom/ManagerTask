import db from '../config/db.js';
import { GoogleGenAI } from '@google/genai';
import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Hiển thị trang chủ (Home) của người dùng
export const getHomePage = async (req, res) => {
    try {
        const userId = req.session.user.id;
        
        // Lấy danh sách dự án của user kèm theo danh sách các giai đoạn
        const [projects] = await db.query(
            'SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC',
            [userId]
        );

        // Lấy chi tiết giai đoạn cho từng dự án
        for (let project of projects) {
            const [stages] = await db.query(
                'SELECT * FROM stages WHERE project_id = ? ORDER BY stage_number ASC',
                [project.id]
            );
            project.stages = stages;
        }

        res.render('home', { 
            user: req.session.user, 
            projects, 
            error: null 
        });
    } catch (error) {
        console.error('Lỗi tải trang chủ:', error);
        res.status(500).send('Lỗi Server');
    }
};

// Xử lý khi người dùng gửi đề bài vào Khung Chat AI
const ai = new GoogleGenAI({});
export const createProjectByAI = async (req, res) => {
    try {
        const userId = req.session.user.id;
        const { promptText } = req.body; 

        if (!promptText || promptText.trim() === '') {
            return res.redirect('/projects');
        }

        // Prompt yêu cầu AI trả về đúng định dạng JSON
        const promptPrompt = `
        Bạn là một Trưởng nhóm kỹ thuật phần mềm chuyên nghiệp. 
        Hãy phân tích đề án sau: "${promptText}".
        Hãy lập kế hoạch chia nhỏ dự án thành các giai đoạn thực tế. 
        Mỗi giai đoạn cần có số giờ phân bổ (tính dựa trên công suất 8 giờ/ngày).
        BẮT BUỘC trả về kết quả dưới dạng JSON thuần túy (không có markdown code block như \`\`\`json) với cấu trúc sau:
        {
          "project_title": "Tên ngắn gọn của dự án",
          "total_days": <tổng số ngày số nguyên>,
          "stages": [
            {
              "number": 1,
              "title": "Tên giai đoạn",
              "allocated_hours": <số giờ số nguyên, bội số của 8 hoặc linh hoạt>,
              "description": "Mô tả chi tiết công việc cần làm"
            }
          ]
        }
        `;

        // Gọi Gemini AI phân tích
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: promptPrompt,
        });

        const rawText = response.text.trim();
        // Làm sạch dữ liệu nếu AI lỡ trả về định dạng markdown
        const cleanJsonStr = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
        const aiResult = JSON.parse(cleanJsonStr);

        // Lưu dự án vào database
        const [projectResult] = await db.query(
            'INSERT INTO projects (user_id, title, description, total_days) VALUES (?, ?, ?, ?)',
            [userId, aiResult.project_title || 'Dự án AI', promptText, aiResult.total_days || 3]
        );
        const projectId = projectResult.insertId;

        // Lưu các giai đoạn AI vừa phân chia vào database
        for (const stage of aiResult.stages) {
            await db.query(
                'INSERT INTO stages (project_id, stage_number, title, description, allocated_hours) VALUES (?, ?, ?, ?, ?)',
                [projectId, stage.number, stage.title, stage.description, stage.allocated_hours]
            );
        }

        res.redirect('/projects');
    } catch (error) {
        console.error('Lỗi AI phân tích thực tế:', error);
        res.redirect('/projects');
    }
};

// Hàm tạo file PDF báo cáo tiến độ
const generateProjectPDF = async (projectId) => {
    try {
        // Lấy thông tin dự án
        const [projects] = await db.query('SELECT * FROM projects WHERE id = ?', [projectId]);
        if (projects.length === 0) return;
        const project = projects[0];

        // Lấy danh sách các giai đoạn
        const [stages] = await db.query('SELECT * FROM stages WHERE project_id = ? ORDER BY stage_number ASC', [projectId]);

        // Tạo tài liệu PDF
        const doc = new PDFDocument({ margin: 50 });
        const reportDir = path.join(__dirname, '../public/reports');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }

        const fileName = `bao_cao_du_an_${project.id}.pdf`;
        const filePath = path.join(reportDir, fileName);
        const writeStream = fs.createWriteStream(filePath);
        doc.pipe(writeStream);

        // Thiết kế nội dung PDF
        doc.fontSize(20).text('BAO CAO TIEN DO DU AN QUAN LY', { align: 'center' });
        doc.moveDown();

        doc.fontSize(14).text(`Ten du an: ${project.title}`);
        doc.text(`Tong thoi gian thuc hien: ${project.total_days} ngay (${project.total_days * 8} gio)`);
        doc.text(`Trang thai: HOAN THANH 100%`);
        doc.moveDown();

        doc.fontSize(16).text('Chi tiet cac giai doan da thuc hien:');
        doc.moveDown(0.5);

        stages.forEach((stage) => {
            doc.fontSize(12).text(`- Giai đoạn ${stage.stage_number}: ${stage.title}`);
            doc.text(`  So gio phan bo: ${stage.allocated_hours} gio`);
            doc.text(`  Mo ta: ${stage.description}`);
            doc.text(`  Link san pham: ${stage.submission_link || 'N/A'}`);
            doc.moveDown(0.5);
        });

        doc.end();

        // Cập nhật trạng thái dự án thành 'completed'
        await db.query('UPDATE projects SET status = "completed" WHERE id = ?', [projectId]);
    } catch (error) {
        console.error('Lỗi khi tạo file PDF báo cáo:', error);
    }
};

// Cập nhật trạng thái / nộp sản phẩm cho từng giai đoạn
export const updateStageStatus = async (req, res) => {
    try {
        const { stageId } = req.params;
        const { submission_link } = req.body;

        // 1. Cập nhật giai đoạn này thành completed
        await db.query(
            'UPDATE stages SET status = "completed", submission_link = ? WHERE id = ?',
            [submission_link || 'Đã nộp sản phẩm', stageId]
        );

        // 2. Tìm xem stage này thuộc project nào
        const [stages] = await db.query('SELECT project_id FROM stages WHERE id = ?', [stageId]);
        if (stages.length > 0) {
            const projectId = stages[0].project_id;

            // 3. Kiểm tra xem còn giai đoạn nào chưa hoàn thành trong dự án này không
            const [pendingStages] = await db.query(
                'SELECT * FROM stages WHERE project_id = ? AND status != "completed"',
                [projectId]
            );

            // Nếu tất cả các giai đoạn đã hoàn thành -> Tự động sinh báo cáo PDF
            if (pendingStages.length === 0) {
                await generateProjectPDF(projectId);
            }
        }

        res.redirect('/projects');
    } catch (error) {
        console.error('Lỗi cập nhật giai đoạn:', error);
        res.redirect('/projects');
    }
};