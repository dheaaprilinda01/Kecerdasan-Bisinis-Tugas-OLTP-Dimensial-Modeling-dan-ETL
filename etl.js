// membuat etl dengan javascript menggunakan data.json
const fs = require('fs');
const path = require('path');

// membaca data dari file data.json
const dataPath = path.join(__dirname, 'data.json');
const rawData = fs.readFileSync(dataPath);
const data = JSON.parse(rawData);
console.log('Data loaded');

const toRowObjects = (obj) => {
    const keys = Object.keys(obj);
    const rows = [];
    for (let i = 0; i < obj[keys[0]].length; i++) {
        let row = {};
        for (const k of keys) {
            row[k] = obj[k][i];
        }
        rows.push(row);
    }
    return rows;
};

const parseDate = (dateStr) => {
    const d = new Date(dateStr);
    if (isNaN(d)) return null;
    return {
        date_value: d.toISOString().split("T")[0],
        day: d.getUTCDate(),
        month: d.getUTCMonth() + 1,
        quarter: Math.floor((d.getUTCMonth() + 3) / 3),
        year: d.getUTCFullYear(),
        weekday: d.toLocaleDateString("en-US", { weekday: "long" }),
    };
};

// extract data
const guestData = toRowObjects(data.guest_data);
const employeeData = toRowObjects(data.employee_data);
const roomData = toRowObjects(data.room_data);
const supplierData = toRowObjects(data.supplier_data);
const itemData = toRowObjects(data.item_data);
const menuData = toRowObjects(data.menu_data);
const reservationData = toRowObjects(data.reservation_data);
const transactionData = toRowObjects(data.transaction_data);
const invoiceData = toRowObjects(data.invoice_data);
const payrollData = toRowObjects(data.payroll_data);
const purchaseData = toRowObjects(data.purchase_data);
const fnbOrderData = toRowObjects(data.fnb_order_data);
console.log('Data extracted');

// transform data
try {
    let dim_guest = guestData;
    let dim_employee = employeeData;
    let dim_room = roomData;
    let dim_supplier = supplierData;
    let dim_item = itemData;
    let dim_menu = menuData;

    let dateSet = new Map();
    function addDate(dateStr) {
        if (!dateStr) return;
        const base = dateStr.includes(" ") ? dateStr.split(" ")[0] : dateStr;
        const d = parseDate(base);
        if (d && !dateSet.has(d.date_value)) {
            dateSet.set(d.date_value, { date_id: dateSet.size + 1, ...d });
        }
    }

    reservationData.forEach(r => {
        addDate(r.check_in_date);
        addDate(r.check_out_date);
    });
    transactionData.forEach(t => {
        addDate(t.checkin_time);
        addDate(t.checkout_time);
    });
    invoiceData.forEach(i => addDate(i.date));
    payrollData.forEach(p => {
        const parts = p.month.split(" ");
        const d = new Date(`${parts[0]} 1, ${parts[1]}`);
        addDate(d.toISOString().split("T")[0]);
    });
    purchaseData.forEach(p => addDate(p.date));

    const dim_date = Array.from(dateSet.values());

    const getDateId = (dateStr) => {
        if (!dateStr) return null;
        const base = dateStr.includes(" ") ? dateStr.split(" ")[0] : dateStr;
        const found = dim_date.find(d => d.date_value === base);
        return found ? found.date_id : null;
    };

    const fact_reservation = reservationData.map(r => ({
        reservation_id: r.id,
        guest_id: r.guest_id,
        room_id: r.room_id,
        check_in_date_id: getDateId(r.check_in_date),
        check_out_date_id: getDateId(r.check_out_date),
        reservation_status: r.reservation_status,
        payment_method: r.payment_method
    }));

    const fact_transaction = transactionData.map(t => ({
        transaction_id: t.id,
        reservation_id: t.reservation_id,
        checkin_date_id: getDateId(t.checkin_time),
        checkout_date_id: getDateId(t.checkout_time),
        tax: t.tax,
        discount: t.discount,
        payment_total: t.payment_total,
        payment_status: t.payment_status
    }));

    const fact_fnb_order = fnbOrderData.map(o => ({
        order_id: o.id,
        guest_id: o.guest_id,
        menu_id: o.menu_id,
        order_date_id: getDateId(new Date().toISOString().split("T")[0]),
        total: o.total,
        price_total: o.price_total,
        status: o.status
    }));

    const fact_payroll = payrollData.map(p => {
        const parts = p.month.split(" ");
        const d = new Date(`${parts[0]} 1, ${parts[1]}`);
        return {
            payroll_id: p.id,
            employee_id: p.employee_id,
            month_id: getDateId(d.toISOString().split("T")[0]),
            salary: p.salary,
            bonus: p.bonus,
            wage_deduction: p.wage_deduction,
            salary_total: p.salary_total
        };
    });

    const fact_purchase = purchaseData.map(p => ({
        purchase_id: p.id,
        supplier_id: p.supplier_id,
        item_id: p.item_id,
        date_id: getDateId(p.date),
        total: p.total,
        price_total: p.price_total
    }));

    // load data warehouse
    const dataWarehouse = {
        dim_date,
        dim_guest,
        dim_employee,
        dim_room,
        dim_supplier,
        dim_item,
        dim_menu,
        fact_reservation,
        fact_transaction,
        fact_fnb_order,
        fact_payroll,
        fact_purchase
    };

    fs.writeFileSync("data_warehouse.json", JSON.stringify(dataWarehouse, null, 2));
    console.log("ETL finished → data_warehouse.json");

} catch (err) {
    console.error("Error:", err);
}
