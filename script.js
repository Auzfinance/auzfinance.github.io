/* ==========================================================================
   Auz Finance — Shared Scripts, Calculators, Two-Stage Enquiry & Analytics
   ========================================================================== */

(function () {
    'use strict';

    function trackEvent(name, params) {
        if (typeof window.gtag === 'function') {
            window.gtag('event', name, params || {});
        }
    }

    function formatAUD(value) {
        if (!isFinite(value)) return '$0';
        return new Intl.NumberFormat('en-AU', {
            style: 'currency',
            currency: 'AUD',
            maximumFractionDigits: 0
        }).format(Math.round(value));
    }

    function calcPeriodicPayment(principal, annualRatePct, years, periodsPerYear, residual) {
        const P = Number(principal) || 0;
        const R = Number(residual) || 0;
        const n = Math.max(1, Math.round((Number(years) || 1) * periodsPerYear));
        const r = (Number(annualRatePct) || 0) / 100 / periodsPerYear;
        if (P <= 0) return 0;
        if (r === 0) return Math.max(0, (P - R) / n);
        const pvResidual = R / Math.pow(1 + r, n);
        const netPrincipal = Math.max(0, P - pvResidual);
        return (netPrincipal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    }

    /* ----------------------------------------------------------------------
       Mobile Navigation
       ---------------------------------------------------------------------- */
    function initMobileNav() {
        const btn = document.getElementById('mobileMenuBtn');
        const nav = document.getElementById('mainNav');
        if (!btn || !nav) return;
        btn.addEventListener('click', function () {
            const isOpen = nav.classList.toggle('open');
            btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
    }

    /* ----------------------------------------------------------------------
       Two-Stage Enquiry Form (Web3Forms)
       ---------------------------------------------------------------------- */
    function initEnquiryForms() {
        const forms = document.querySelectorAll('.auz-enquiry-form');
        forms.forEach(function (form) {
            const stage1 = form.querySelector('[data-stage="1"]');
            const stage2 = form.querySelector('[data-stage="2"]');
            const pill1 = form.querySelector('[data-pill="1"]');
            const pill2 = form.querySelector('[data-pill="2"]');
            const nextBtn = form.querySelector('[data-next-stage]');
            const backBtn = form.querySelector('[data-prev-stage]');
            const statusEl = form.querySelector('.form-status');
            const sourceInput = form.querySelector('input[name="source_page"]');

            if (sourceInput) {
                sourceInput.value = window.location.pathname || '/';
            }

            function goToStage(num) {
                if (!stage1 || !stage2) return;
                if (num === 2) {
                    const reqs = stage1.querySelectorAll('[required]');
                    for (let i = 0; i < reqs.length; i++) {
                        if (!reqs[i].checkValidity()) {
                            reqs[i].reportValidity();
                            return;
                        }
                    }
                    stage1.classList.remove('active');
                    stage2.classList.add('active');
                    if (pill1) pill1.classList.remove('active');
                    if (pill2) pill2.classList.add('active');
                    trackEvent('enquiry_start', { page_path: window.location.pathname });
                } else {
                    stage2.classList.remove('active');
                    stage1.classList.add('active');
                    if (pill2) pill2.classList.remove('active');
                    if (pill1) pill1.classList.add('active');
                }
            }

            if (nextBtn) {
                nextBtn.addEventListener('click', function () { goToStage(2); });
            }
            if (backBtn) {
                backBtn.addEventListener('click', function () { goToStage(1); });
            }

            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                if (!form.checkValidity()) {
                    form.reportValidity();
                    return;
                }
                const submitBtn = form.querySelector('button[type="submit"]');
                const origText = submitBtn ? submitBtn.textContent : 'Submit';
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Sending...';
                }
                if (statusEl) {
                    statusEl.textContent = '';
                    statusEl.style.color = '';
                }

                try {
                    const formData = new FormData(form);
                    const res = await fetch('https://api.web3forms.com/submit', {
                        method: 'POST',
                        body: formData
                    });
                    const data = await res.json();
                    if (data.success) {
                        trackEvent('enquiry_submit', {
                            page_path: window.location.pathname,
                            category: formData.get('service') || 'general'
                        });
                        window.location.href = '/success.html';
                    } else {
                        throw new Error(data.message || 'Submission failed');
                    }
                } catch (err) {
                    if (statusEl) {
                        statusEl.textContent = 'We could not send your enquiry right now. Please call +61 425 856 164 or email manpreet@auzfinance.com.';
                        statusEl.style.color = '#b91c1c';
                    }
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = origText;
                    }
                }
            });
        });
    }

    /* ----------------------------------------------------------------------
       Calculator 1: Borrowing Power
       ---------------------------------------------------------------------- */
    function initBorrowingPowerCalc() {
        const root = document.getElementById('calc-borrowing-power');
        if (!root) return;

        let started = false;
        const fields = ['bpIncome', 'bpOtherIncome', 'bpExpenses', 'bpDebts', 'bpDependants', 'bpRate', 'bpTerm'];
        function update() {
            const income = Number(document.getElementById('bpIncome').value) || 0;
            const other = Number(document.getElementById('bpOtherIncome').value) || 0;
            const expenses = Number(document.getElementById('bpExpenses').value) || 0;
            const debts = Number(document.getElementById('bpDebts').value) || 0;
            const dependants = Number(document.getElementById('bpDependants').value) || 0;
            const rate = Number(document.getElementById('bpRate').value) || 6.25;
            const term = Number(document.getElementById('bpTerm').value) || 30;

            const netMonthlyIncome = (income + other) * 0.74 / 12;
            const dependantAllowance = dependants * 450;
            const surplusMonthly = Math.max(0, netMonthlyIncome - expenses - debts - dependantAllowance);

            // Assessability buffer (+3.0% p.a. serviceability buffer)
            const assessRate = (rate + 3.0) / 100 / 12;
            const n = term * 12;
            let maxLoan = 0;
            if (surplusMonthly > 0 && assessRate > 0) {
                maxLoan = surplusMonthly * (1 - Math.pow(1 + assessRate, -n)) / assessRate;
            }
            const conservative = maxLoan * 0.9;

            document.getElementById('bpResultRange').textContent =
                formatAUD(conservative) + ' – ' + formatAUD(maxLoan);
            document.getElementById('bpSurplus').textContent = formatAUD(surplusMonthly) + '/mo';
            document.getElementById('bpAssessRate').textContent = (rate + 3.0).toFixed(2) + '% p.a.';
            document.getElementById('bpEstRepay').textContent =
                formatAUD(calcPeriodicPayment(maxLoan, rate, term, 12, 0)) + '/mo';
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'borrowing_power' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator 2: Home Loan Repayments
       ---------------------------------------------------------------------- */
    function initHomeLoanCalc() {
        const root = document.getElementById('calc-home-loan');
        if (!root) return;

        let started = false;
        const fields = ['hlAmount', 'hlRate', 'hlTerm', 'hlFreq'];
        function update() {
            const amount = Number(document.getElementById('hlAmount').value) || 0;
            const rate = Number(document.getElementById('hlRate').value) || 0;
            const term = Number(document.getElementById('hlTerm').value) || 30;
            const freq = Number(document.getElementById('hlFreq').value) || 12;

            const payment = calcPeriodicPayment(amount, rate, term, freq, 0);
            const totalPaid = payment * term * freq;
            const totalInterest = Math.max(0, totalPaid - amount);
            const label = freq === 52 ? '/wk' : freq === 26 ? '/fn' : '/mo';

            document.getElementById('hlResult').textContent = formatAUD(payment) + label;
            document.getElementById('hlTotalInterest').textContent = formatAUD(totalInterest);
            document.getElementById('hlTotalPaid').textContent = formatAUD(totalPaid);
            document.getElementById('hlAssumedRate').textContent = rate.toFixed(2) + '% p.a.';
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'home_loan_repayments' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator 2b: Offset Account Savings
       ---------------------------------------------------------------------- */
    function initOffsetCalc() {
        const root = document.getElementById('calc-offset');
        if (!root) return;

        let started = false;
        const fields = ['offAmount', 'offRate', 'offTerm', 'offBalance', 'offFreq'];

        function update() {
            const amount = Math.max(0, Number(document.getElementById('offAmount').value) || 0);
            const rate = Math.max(0, Number(document.getElementById('offRate').value) || 0);
            const term = Math.max(1, Number(document.getElementById('offTerm').value) || 30);
            const offset = Math.max(0, Number(document.getElementById('offBalance').value) || 0);
            const freq = Number(document.getElementById('offFreq').value) || 12;

            const payment = calcPeriodicPayment(amount, rate, term, freq, 0);
            const totalPeriods = term * freq;
            const totalInterestWithout = Math.max(0, payment * totalPeriods - amount);

            let balance = amount;
            let totalInterestWith = 0;
            let periodsWith = 0;
            const periodicRate = rate / 100 / freq;

            if (amount > 0 && payment > 0) {
                while (balance > 0.01 && periodsWith < totalPeriods * 2) {
                    const effectivePrincipal = Math.max(0, balance - offset);
                    const interest = effectivePrincipal * periodicRate;
                    totalInterestWith += interest;
                    const principalPaid = payment - interest;
                    if (principalPaid <= 0) {
                        periodsWith = totalPeriods;
                        totalInterestWith = totalInterestWithout;
                        break;
                    }
                    if (balance + interest <= payment) {
                        periodsWith += 1;
                        balance = 0;
                        break;
                    }
                    balance = balance + interest - payment;
                    periodsWith += 1;
                }
            }

            const interestSaved = Math.max(0, totalInterestWithout - totalInterestWith);
            const periodsSaved = Math.max(0, totalPeriods - periodsWith);
            const monthsSavedTotal = Math.round((periodsSaved / freq) * 12);
            const yearsSaved = Math.floor(monthsSavedTotal / 12);
            const monthsSaved = monthsSavedTotal % 12;

            document.getElementById('offInterestSaved').textContent = formatAUD(interestSaved);
            document.getElementById('offTimeSaved').textContent = yearsSaved + ' yrs ' + monthsSaved + ' mos';
            document.getElementById('offInterestWithout').textContent = formatAUD(totalInterestWithout);
            document.getElementById('offInterestWith').textContent = formatAUD(totalInterestWith);
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'offset_account' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator 3: Refinance Comparison
       ---------------------------------------------------------------------- */
    function initRefinanceCalc() {
        const root = document.getElementById('calc-refinance');
        if (!root) return;

        let started = false;
        const fields = ['rfBalance', 'rfCurrentRate', 'rfNewRate', 'rfTerm', 'rfSwitchCost'];
        function update() {
            const balance = Number(document.getElementById('rfBalance').value) || 0;
            const curRate = Number(document.getElementById('rfCurrentRate').value) || 0;
            const newRate = Number(document.getElementById('rfNewRate').value) || 0;
            const term = Number(document.getElementById('rfTerm').value) || 25;
            const switchCost = Number(document.getElementById('rfSwitchCost').value) || 0;

            const curMonthly = calcPeriodicPayment(balance, curRate, term, 12, 0);
            const newMonthly = calcPeriodicPayment(balance, newRate, term, 12, 0);
            const monthlyDiff = curMonthly - newMonthly;
            const threeYearNet = (monthlyDiff * 36) - switchCost;

            document.getElementById('rfMonthlyDiff').textContent = formatAUD(monthlyDiff) + '/mo';
            document.getElementById('rfCurMonthly').textContent = formatAUD(curMonthly) + '/mo';
            document.getElementById('rfNewMonthly').textContent = formatAUD(newMonthly) + '/mo';
            document.getElementById('rfThreeYear').textContent = formatAUD(threeYearNet);
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'refinance' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator 4: Car Loan
       ---------------------------------------------------------------------- */
    function initCarLoanCalc() {
        const root = document.getElementById('calc-car-loan');
        if (!root) return;

        let started = false;
        const fields = ['clPrice', 'clDeposit', 'clRate', 'clTerm', 'clFreq'];
        function update() {
            const price = Number(document.getElementById('clPrice').value) || 0;
            const deposit = Number(document.getElementById('clDeposit').value) || 0;
            const rate = Number(document.getElementById('clRate').value) || 0;
            const term = Number(document.getElementById('clTerm').value) || 5;
            const freq = Number(document.getElementById('clFreq').value) || 12;

            const financed = Math.max(0, price - deposit);
            const payment = calcPeriodicPayment(financed, rate, term, freq, 0);
            const totalPaid = payment * term * freq;
            const totalInterest = Math.max(0, totalPaid - financed);
            const label = freq === 52 ? '/wk' : freq === 26 ? '/fn' : '/mo';

            document.getElementById('clResult').textContent = formatAUD(payment) + label;
            document.getElementById('clFinanced').textContent = formatAUD(financed);
            document.getElementById('clInterest').textContent = formatAUD(totalInterest);
            document.getElementById('clAssumedRate').textContent = rate.toFixed(2) + '% p.a.';
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'car_loan' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator 5: Truck & Equipment Finance
       ---------------------------------------------------------------------- */
    function initTruckEquipmentCalc() {
        const root = document.getElementById('calc-truck-equipment');
        if (!root) return;

        let started = false;
        const fields = ['tePrice', 'teDeposit', 'teBalloonPct', 'teRate', 'teTerm'];
        function update() {
            const price = Number(document.getElementById('tePrice').value) || 0;
            const deposit = Number(document.getElementById('teDeposit').value) || 0;
            const balloonPct = Number(document.getElementById('teBalloonPct').value) || 0;
            const rate = Number(document.getElementById('teRate').value) || 0;
            const term = Number(document.getElementById('teTerm').value) || 5;

            const financed = Math.max(0, price - deposit);
            const balloonAmt = financed * (balloonPct / 100);
            const monthly = calcPeriodicPayment(financed, rate, term, 12, balloonAmt);

            document.getElementById('teResult').textContent = formatAUD(monthly) + '/mo';
            document.getElementById('teFinanced').textContent = formatAUD(financed);
            document.getElementById('teBalloonAmt').textContent = formatAUD(balloonAmt);
            document.getElementById('teAssumedRate').textContent = rate.toFixed(2) + '% p.a.';
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'truck_equipment' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator: Stamp Duty & Transfer Fees
       ---------------------------------------------------------------------- */
    function calcStateStampDuty(state, price, buyerType, propType) {
        if (price <= 0) return 0;
        let duty = 0;

        if (state === 'VIC') {
            if (price <= 25000) duty = price * 0.014;
            else if (price <= 130000) duty = 350 + (price - 25000) * 0.024;
            else if (price <= 960000) duty = 2870 + (price - 130000) * 0.06;
            else if (price <= 2000000) duty = price * 0.055;
            else duty = 110000 + (price - 2000000) * 0.065;

            if (buyerType === 'fhb' && propType !== 'land') {
                if (price <= 600000) duty = 0;
                else if (price < 750000) duty = duty * ((price - 600000) / 150000);
            }
        } else if (state === 'NSW') {
            if (price <= 17000) duty = price * 0.0125;
            else if (price <= 36000) duty = 212 + (price - 17000) * 0.015;
            else if (price <= 97000) duty = 497 + (price - 36000) * 0.0175;
            else if (price <= 364000) duty = 1565 + (price - 97000) * 0.035;
            else if (price <= 1212000) duty = 10910 + (price - 364000) * 0.045;
            else duty = 49070 + (price - 1212000) * 0.055;

            if (buyerType === 'fhb' && propType !== 'land') {
                if (price <= 800000) duty = 0;
                else if (price < 1000000) duty = duty * ((price - 800000) / 200000);
            }
        } else if (state === 'QLD') {
            if (price <= 5000) duty = 0;
            else if (price <= 75000) duty = (price - 5000) * 0.015;
            else if (price <= 540000) duty = 1050 + (price - 75000) * 0.035;
            else if (price <= 1000000) duty = 17325 + (price - 540000) * 0.045;
            else duty = 38025 + (price - 1000000) * 0.0575;

            if (buyerType === 'fhb' && propType !== 'land') {
                if (price <= 700000) duty = 0;
                else if (price < 800000) duty = duty * ((price - 700000) / 100000);
            }
        } else if (state === 'WA') {
            if (price <= 120000) duty = price * 0.019;
            else if (price <= 150000) duty = 2280 + (price - 120000) * 0.0285;
            else if (price <= 360000) duty = 3135 + (price - 150000) * 0.038;
            else if (price <= 725000) duty = 11115 + (price - 360000) * 0.0475;
            else duty = 28453 + (price - 725000) * 0.0515;

            if (buyerType === 'fhb' && propType !== 'land') {
                if (price <= 450000) duty = 0;
                else if (price < 600000) duty = duty * ((price - 450000) / 150000);
            }
        } else if (state === 'SA') {
            if (price <= 12000) duty = price * 0.01;
            else if (price <= 30000) duty = 120 + (price - 12000) * 0.02;
            else if (price <= 50000) duty = 480 + (price - 30000) * 0.03;
            else if (price <= 100000) duty = 1080 + (price - 50000) * 0.035;
            else if (price <= 200000) duty = 2830 + (price - 100000) * 0.04;
            else if (price <= 250000) duty = 6830 + (price - 200000) * 0.0425;
            else if (price <= 300000) duty = 8955 + (price - 250000) * 0.0475;
            else if (price <= 500000) duty = 11330 + (price - 300000) * 0.05;
            else duty = 21330 + (price - 500000) * 0.055;

            if (buyerType === 'fhb' && propType === 'new') {
                duty = 0;
            }
        } else if (state === 'TAS') {
            if (price <= 3000) duty = 50;
            else if (price <= 25000) duty = 50 + (price - 3000) * 0.0175;
            else if (price <= 75000) duty = 435 + (price - 25000) * 0.0225;
            else if (price <= 200000) duty = 1560 + (price - 75000) * 0.035;
            else if (price <= 375000) duty = 5935 + (price - 200000) * 0.04;
            else if (price <= 725000) duty = 12935 + (price - 375000) * 0.0425;
            else duty = 27810 + (price - 725000) * 0.045;

            if (buyerType === 'fhb' && propType === 'established' && price <= 750000) {
                duty = 0;
            }
        } else if (state === 'ACT') {
            if (price <= 260000) duty = price * 0.0049;
            else if (price <= 300000) duty = 1274 + (price - 260000) * 0.022;
            else if (price <= 500000) duty = 2154 + (price - 300000) * 0.034;
            else if (price <= 750000) duty = 8954 + (price - 500000) * 0.0432;
            else if (price <= 1000000) duty = 19754 + (price - 750000) * 0.059;
            else duty = 34504 + (price - 1000000) * 0.064;

            if (buyerType === 'fhb' && price <= 1000000) {
                duty = 0;
            }
        } else if (state === 'NT') {
            if (price <= 525000) {
                const v = price / 1000;
                duty = (0.06571441 * v * v) + (15 * v);
            } else if (price <= 3000000) {
                duty = price * 0.0495;
            } else {
                duty = price * 0.0575;
            }
        }

        return Math.max(0, duty);
    }

    function initStampDutyCalc() {
        const root = document.getElementById('calc-stamp-duty');
        if (!root) return;

        let started = false;
        const fields = ['sdState', 'sdPrice', 'sdBuyerType', 'sdPropType', 'sdForeign'];
        const stateFees = {
            VIC: { mortgage: 128, transfer: 105 + 2.34, foreignRate: 0.08 },
            NSW: { mortgage: 165, transfer: 165, foreignRate: 0.09 },
            QLD: { mortgage: 231, transfer: 231, foreignRate: 0.08 },
            WA:  { mortgage: 210, transfer: 210, foreignRate: 0.07 },
            SA:  { mortgage: 192, transfer: 192, foreignRate: 0.07 },
            TAS: { mortgage: 158, transfer: 238, foreignRate: 0.08 },
            ACT: { mortgage: 172, transfer: 462, foreignRate: 0.00 },
            NT:  { mortgage: 172, transfer: 172, foreignRate: 0.00 }
        };

        function update() {
            const state = document.getElementById('sdState').value;
            const price = Number(document.getElementById('sdPrice').value) || 0;
            const buyerType = document.getElementById('sdBuyerType').value;
            const propType = document.getElementById('sdPropType').value;
            const isForeign = document.getElementById('sdForeign').value === 'yes';

            const fees = stateFees[state] || stateFees.VIC;
            const duty = calcStateStampDuty(state, price, buyerType, propType);
            const mortgageFee = price > 0 ? fees.mortgage : 0;
            const transferFee = price > 0 ? (state === 'VIC' ? Math.min(3626, 105 + (price / 1000) * 2.34) : fees.transfer) : 0;
            const foreignFee = isForeign ? price * fees.foreignRate : 0;
            const total = duty + mortgageFee + transferFee + foreignFee;

            document.getElementById('sdTotal').textContent = formatAUD(total);
            document.getElementById('sdDuty').textContent = formatAUD(duty);
            document.getElementById('sdMortgageFee').textContent = formatAUD(mortgageFee);
            document.getElementById('sdTransferFee').textContent = formatAUD(transferFee);
            document.getElementById('sdForeignFee').textContent = formatAUD(foreignFee);
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                const evt = el.tagName === 'SELECT' ? 'change' : 'input';
                el.addEventListener(evt, function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'stamp_duty' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator: Rent vs. Buy
       ---------------------------------------------------------------------- */
    function initRentVsBuyCalc() {
        const root = document.getElementById('calc-rent-vs-buy');
        if (!root) return;

        let started = false;
        const fields = ['rvbPrice', 'rvbDeposit', 'rvbRate', 'rvbYears', 'rvbRent', 'rvbRentGrowth', 'rvbPropGrowth', 'rvbInvReturn'];

        function update() {
            const price = Number(document.getElementById('rvbPrice').value) || 0;
            const deposit = Number(document.getElementById('rvbDeposit').value) || 0;
            const rate = Number(document.getElementById('rvbRate').value) || 0;
            const years = Math.max(1, Number(document.getElementById('rvbYears').value) || 10);
            const weeklyRent = Number(document.getElementById('rvbRent').value) || 0;
            const rentGrowth = (Number(document.getElementById('rvbRentGrowth').value) || 0) / 100;
            const propGrowth = (Number(document.getElementById('rvbPropGrowth').value) || 0) / 100;
            const invReturn = (Number(document.getElementById('rvbInvReturn').value) || 0) / 100;

            const loan = Math.max(0, price - deposit);
            const monthlyRate = (rate / 100) / 12;
            const monthlyMortgage = calcPeriodicPayment(loan, rate, 30, 12);

            let remainingLoan = loan;
            let portfolio = deposit;
            let currentMonthlyRent = (weeklyRent * 52) / 12;

            for (let m = 1; m <= years * 12; m++) {
                if (remainingLoan > 0) {
                    const interest = remainingLoan * monthlyRate;
                    const principal = Math.min(remainingLoan, monthlyMortgage - interest);
                    remainingLoan = Math.max(0, remainingLoan - principal);
                }

                const monthlyOwnershipCost = monthlyMortgage + (price * 0.012) / 12;
                const monthlyDiff = monthlyOwnershipCost - currentMonthlyRent;
                portfolio = portfolio * (1 + invReturn / 12) + monthlyDiff;

                if (m % 12 === 0) {
                    currentMonthlyRent *= (1 + rentGrowth);
                }
            }

            const futurePropValue = price * Math.pow(1 + propGrowth, years);
            const buyWealth = futurePropValue - remainingLoan;
            const rentWealth = Math.max(0, portfolio);
            const diff = buyWealth - rentWealth;

            document.getElementById('rvbWinnerLabel').textContent = diff >= 0 ? 'Buying Ahead By (Net Wealth)' : 'Renting & Investing Ahead By';
            document.getElementById('rvbAdvantage').textContent = formatAUD(Math.abs(diff));
            document.getElementById('rvbBuyWealth').textContent = formatAUD(buyWealth);
            document.getElementById('rvbRentWealth').textContent = formatAUD(rentWealth);
            document.getElementById('rvbFutureProp').textContent = formatAUD(futurePropValue);
            document.getElementById('rvbRemainingLoan').textContent = formatAUD(remainingLoan);
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'rent_vs_buy' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator: Equity Release
       ---------------------------------------------------------------------- */
    function initEquityReleaseCalc() {
        const root = document.getElementById('calc-equity-release');
        if (!root) return;

        let started = false;
        const fields = ['eqValue', 'eqBalance', 'eqLvr', 'eqPurpose'];

        function update() {
            const value = Number(document.getElementById('eqValue').value) || 0;
            const balance = Number(document.getElementById('eqBalance').value) || 0;
            const targetLvr = Number(document.getElementById('eqLvr').value) || 80;

            const totalEquity = Math.max(0, value - balance);
            const maxLoan = value * (targetLvr / 100);
            const usableEquity = Math.max(0, maxLoan - balance);
            const currentLvr = value > 0 ? (balance / value) * 100 : 0;

            document.getElementById('eqUsable').textContent = formatAUD(usableEquity);
            document.getElementById('eqTotal').textContent = formatAUD(totalEquity);
            document.getElementById('eqCurrentLvr').textContent = currentLvr.toFixed(1) + '%';
            document.getElementById('eqMaxLoan').textContent = formatAUD(maxLoan);
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                const evt = el.tagName === 'SELECT' ? 'change' : 'input';
                el.addEventListener(evt, function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'equity_release' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator: Debt Consolidation
       ---------------------------------------------------------------------- */
    function initDebtConsolidationCalc() {
        const root = document.getElementById('calc-debt-consolidation');
        if (!root) return;

        let started = false;
        const fields = ['dcHomeLoan', 'dcHomeRate', 'dcCardBal', 'dcCardRate', 'dcPersonalBal', 'dcPersonalRate', 'dcNewRate', 'dcTerm'];

        function update() {
            const homeLoan = Number(document.getElementById('dcHomeLoan').value) || 0;
            const homeRate = Number(document.getElementById('dcHomeRate').value) || 0;
            const cardBal = Number(document.getElementById('dcCardBal').value) || 0;
            const cardRate = Number(document.getElementById('dcCardRate').value) || 0;
            const personalBal = Number(document.getElementById('dcPersonalBal').value) || 0;
            const personalRate = Number(document.getElementById('dcPersonalRate').value) || 0;
            const newRate = Number(document.getElementById('dcNewRate').value) || 0;
            const term = Math.max(1, Number(document.getElementById('dcTerm').value) || 25);

            const homeMonthly = calcPeriodicPayment(homeLoan, homeRate, term, 12);
            const cardMonthly = cardBal > 0 ? Math.max(cardBal * 0.03, calcPeriodicPayment(cardBal, cardRate, 5, 12)) : 0;
            const personalMonthly = calcPeriodicPayment(personalBal, personalRate, 5, 12);

            const currentMonthly = homeMonthly + cardMonthly + personalMonthly;
            const totalDebt = homeLoan + cardBal + personalBal;
            const newMonthly = calcPeriodicPayment(totalDebt, newRate, term, 12);
            const monthlySavings = Math.max(0, currentMonthly - newMonthly);

            document.getElementById('dcMonthlySavings').textContent = formatAUD(monthlySavings) + '/mo';
            document.getElementById('dcCurrentMonthly').textContent = formatAUD(currentMonthly) + '/mo';
            document.getElementById('dcNewMonthly').textContent = formatAUD(newMonthly) + '/mo';
            document.getElementById('dcTotalDebt').textContent = formatAUD(totalDebt);
            document.getElementById('dcAnnualSavings').textContent = formatAUD(monthlySavings * 12) + '/yr';
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'debt_consolidation' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Calculator: Rental Yield
       ---------------------------------------------------------------------- */
    function initRentalYieldCalc() {
        const root = document.getElementById('calc-rental-yield');
        if (!root) return;

        let started = false;
        const fields = ['ryPrice', 'ryRent', 'ryWeeks', 'ryMgmt', 'ryRates', 'ryMaint', 'ryLoan', 'ryRate'];

        function update() {
            const price = Number(document.getElementById('ryPrice').value) || 0;
            const weeklyRent = Number(document.getElementById('ryRent').value) || 0;
            const weeks = Number(document.getElementById('ryWeeks').value) || 50;
            const mgmtPct = Number(document.getElementById('ryMgmt').value) || 0;
            const rates = Number(document.getElementById('ryRates').value) || 0;
            const maint = Number(document.getElementById('ryMaint').value) || 0;
            const loan = Number(document.getElementById('ryLoan').value) || 0;
            const rate = Number(document.getElementById('ryRate').value) || 0;

            const annualRent = weeklyRent * weeks;
            const mgmtFee = annualRent * (mgmtPct / 100);
            const totalExpenses = mgmtFee + rates + maint;
            const netRent = annualRent - totalExpenses;
            const annualInterest = loan * (rate / 100);
            const cashFlow = netRent - annualInterest;

            const grossYield = price > 0 ? (annualRent / price) * 100 : 0;
            const netYield = price > 0 ? (netRent / price) * 100 : 0;

            document.getElementById('ryNetYield').textContent = netYield.toFixed(2) + '%';
            document.getElementById('ryGrossYield').textContent = grossYield.toFixed(2) + '%';
            document.getElementById('ryAnnualRent').textContent = formatAUD(annualRent);
            document.getElementById('ryExpenses').textContent = formatAUD(totalExpenses);
            document.getElementById('ryCashFlow').textContent = (cashFlow < 0 ? '-' : '') + formatAUD(Math.abs(cashFlow)) + '/yr';
        }

        fields.forEach(function (id) {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function () {
                    if (!started) {
                        started = true;
                        trackEvent('calculator_start', { calculator: 'rental_yield' });
                    }
                    update();
                });
            }
        });
        update();
    }

    /* ----------------------------------------------------------------------
       Articles Category Filter
       ---------------------------------------------------------------------- */
    function initArticleFilter() {
        const buttons = document.querySelectorAll('[data-article-filter]');
        const cards = document.querySelectorAll('[data-article-category]');
        if (!buttons.length || !cards.length) return;

        buttons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                const filter = btn.getAttribute('data-article-filter');
                buttons.forEach(function (b) { b.classList.remove('btn-primary'); b.classList.add('btn-outline'); });
                btn.classList.remove('btn-outline');
                btn.classList.add('btn-primary');

                cards.forEach(function (card) {
                    const cat = card.getAttribute('data-article-category');
                    card.style.display = (filter === 'all' || cat === filter) ? 'flex' : 'none';
                });
            });
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        initMobileNav();
        initEnquiryForms();
        initBorrowingPowerCalc();
        initHomeLoanCalc();
        initOffsetCalc();
        initRefinanceCalc();
        initCarLoanCalc();
        initTruckEquipmentCalc();
        initStampDutyCalc();
        initRentVsBuyCalc();
        initEquityReleaseCalc();
        initDebtConsolidationCalc();
        initRentalYieldCalc();
        initArticleFilter();
    });
})();
