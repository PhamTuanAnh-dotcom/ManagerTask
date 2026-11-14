import PDFDocument from 'pdfkit';
import fs from 'fs';

export const generateProjectReport = (project, stages) => {
    const doc = new PDFDocument();
    const filePath = `./public/reports/project_${project.id}_report.pdf`;
    
    doc.pipe(fs.createWriteStream(filePath));

    // Tiêu đề báo cáo
    doc.fontSize(20).text('BAO CAO TIEN DO DU AN', { align: 'center' });
    doc.moveDown();

    doc.fontSize(14).text(`Ten du an: ${project.title}`);
    doc.text(`Thoi gian thuc hien: ${project.total_days} ngay`);
    doc.text(`Trang thai: Hoan thanh 100%`);
    doc.moveDown();

    doc.fontSize(16).text('Chi tiet cac giai doan:');
    stages.forEach((stage, index) => {
        doc.fontSize(12).text(`${index + 1}. ${stage.title} (${stage.allocated_hours} giờ)`);
        doc.text(`   Mo ta: ${stage.description}`);
        doc.text(`   Trang thai: Da hoan thanh va nop san pham.`);
        doc.moveDown(0.5);
    });

    doc.end();
    return filePath;
};