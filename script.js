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
        initArticleFilter();
    });
})();
