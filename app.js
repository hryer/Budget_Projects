// Budgety: ES5 module-pattern budget tracker.
// budgetController keeps the data, UIController touches the DOM and
// controller wires the two together. Nothing is persisted.

// BUDGET CONTROLLER
var budgetController = (function(){

	var Expense = function(id,description,value){
		this.id = id;
		this.description = description;
		this.value = value;
		this.percentage = -1;
	};

	Expense.prototype.calcPercentage = function(totalIncome){
		if(totalIncome > 0){
			this.percentage = Math.round((this.value / totalIncome) * 100);
		}else{
			this.percentage = -1;
		}
	};

	Expense.prototype.getPercentage = function(){
		return this.percentage;
	};

	var Income = function(id,description,value){
		this.id = id;
		this.description = description;
		this.value = value;
	};

	var data = {
		allItems: { exp: [], inc: [] },
		totals: { exp: 0, inc: 0 },
		budget: 0,
		percentage: -1
	};

	// ids only ever grow, so a deleted id is never handed out again
	var nextId = { exp: 0, inc: 0 };

	var calculateTotal = function(type){
		var sum = 0;
		data.allItems[type].forEach(function(cur){
			sum += cur.value;
		});
		// round to cents so float sums do not drift (0.1 + 0.2)
		data.totals[type] = Math.round(sum * 100) / 100;
	};

	return {
		addItem: function(type,des,val){
			var ID = nextId[type]++;
			var newItem = type === 'exp' ? new Expense(ID,des,val) : new Income(ID,des,val);
			data.allItems[type].push(newItem);
			return newItem;
		},

		deleteItem: function(type,id){
			var index = data.allItems[type].map(function(cur){ return cur.id; }).indexOf(id);
			if(index !== -1){
				data.allItems[type].splice(index,1);
			}
		},

		calculateBudget: function(){
			calculateTotal('exp');
			calculateTotal('inc');
			// round so a fully spent income is exactly 0, not 1e-13
			data.budget = Math.round((data.totals.inc - data.totals.exp) * 100) / 100;
			if(data.totals.inc > 0){
				data.percentage = Math.round((data.totals.exp / data.totals.inc) * 100);
			}else{
				data.percentage = -1;
			}
		},

		calculatePercentages: function(){
			data.allItems.exp.forEach(function(cur){
				cur.calcPercentage(data.totals.inc);
			});
		},

		getPercentages: function(){
			return data.allItems.exp.map(function(cur){
				return cur.getPercentage();
			});
		},

		getBudget: function(){
			return {
				budget: data.budget,
				totalInc: data.totals.inc,
				totalExp: data.totals.exp,
				percentage: data.percentage,
				countInc: data.allItems.inc.length,
				countExp: data.allItems.exp.length
			};
		}
	};

})();

// UI CONTROLLER
var UIController = (function(){
	var SITE_YEAR = 2017;

	var DOMstrings = {
		form: '.add__container',
		inputType: '.add__type',
		inputDescription: '.add__description',
		inputValue: '.add__value',
		inputBtnLabel: '.add__btn-label',
		error: '.add__error',
		errorText: '.add__error-text',
		composer: '.composer',
		incomeContainer: '.income__list',
		expensesContainer: '.expenses__list',
		incomeCount: '.income__count',
		expensesCount: '.expenses__count',
		summary: '.summary',
		budgetLabel: '.budget__value',
		incomeLabel: '.budget__income--value',
		expensesLabel: '.budget__expenses--value',
		percentageLabel: '.budget__expenses--percentage',
		meter: '.meter',
		meterFill: '.meter__fill',
		container: '.container',
		expensesPercLabel: '.item__percentage',
		dateLabel: '.budget__title--month',
		meterLeft: '.meter__left',
		daily: '.summary__daily',
		amountSign: '.amount__sign',
		preview: '.add__preview',
		previewValue: '.add__preview-value',
		sampleBtn: '.add__sample'
	};

	var $ = function(sel){ return document.querySelector(sel); };

	// 2310.4567 -> "+ 2,310.46", 2000 -> "+ 2,000.00"
	var formatNumber = function(num,type){
		var numSplit = Math.abs(num).toFixed(2).split('.');
		var int = numSplit[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
		// no-break space keeps the sign on the same line as the digits
		return (type === 'exp' ? '-' : '+') + '\u00a0' + int + '.' + numSplit[1];
	};

	// escape user-entered text before it goes into an HTML string
	var escapeHTML = function(str){
		return String(str)
			.replace(/&/g,'&amp;')
			.replace(/</g,'&lt;')
			.replace(/>/g,'&gt;')
			.replace(/"/g,'&quot;')
			.replace(/'/g,'&#39;');
	};

	// 1350 -> "1,350.00" (no sign), for running text
	var formatPlain = function(num){
		return formatNumber(num,'inc').slice(2);
	};

	var months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
	// days left in the current month, today included (set by displayMonth)
	var period = { month: '', daysLeft: 1 };

	var nodeListForEach = function(list,callback){
		for(var i = 0; i < list.length; i++){
			callback(list[i],i);
		}
	};

	var setCount = function(sel,n){
		var el = $(sel);
		el.textContent = n;
		el.setAttribute('aria-label', n + (n === 1 ? ' entry' : ' entries'));
	};

	return {
		getInput: function(){
			return {
				type: $(DOMstrings.inputType + ' input:checked').value,
				description: $(DOMstrings.inputDescription).value.trim(),
				rawValue: $(DOMstrings.inputValue).value,
				value: parseFloat($(DOMstrings.inputValue).value)
			};
		},

		addListItem: function(obj,type){
			var desc = escapeHTML(obj.description);
			var html =
				'<li class="item item--' + type + '" id="' + type + '-' + obj.id + '">' +
					(type === 'exp'
						// share-of-income bar under the name (YNAB / Copilot category rows)
						? '<span class="item__main"><span class="item__description">' + desc + '</span>' +
							'<span class="item__bar" aria-hidden="true"><span class="item__bar-fill"></span></span></span>'
						: '<span class="item__description">' + desc + '</span>') +
					'<span class="item__meta">' +
						'<span class="item__value">' + formatNumber(obj.value,type) + '</span>' +
						(type === 'exp' ? '<span class="item__percentage">---</span>' : '') +
						'<button type="button" class="item__delete--btn" aria-label="Delete ' + desc + '">' +
							'<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>' +
						'</button>' +
					'</span>' +
				'</li>';

			$(type === 'inc' ? DOMstrings.incomeContainer : DOMstrings.expensesContainer)
				.insertAdjacentHTML('beforeend',html);
		},

		deleteListItem: function(selectorID){
			var el = document.getElementById(selectorID);
			if(el){
				el.parentNode.removeChild(el);
			}
		},

		clearFields: function(){
			$(DOMstrings.inputDescription).value = '';
			$(DOMstrings.inputValue).value = '';
			$(DOMstrings.preview).hidden = true;
			$(DOMstrings.inputDescription).focus();
		},

		showError: function(message,field){
			var desc = $(DOMstrings.inputDescription);
			var val = $(DOMstrings.inputValue);
			desc.setAttribute('aria-invalid', field === 'description' ? 'true' : 'false');
			val.setAttribute('aria-invalid', field === 'value' ? 'true' : 'false');
			$(DOMstrings.errorText).textContent = message;
			$(DOMstrings.error).hidden = false;
			(field === 'value' ? val : desc).focus();
		},

		clearError: function(){
			$(DOMstrings.inputDescription).removeAttribute('aria-invalid');
			$(DOMstrings.inputValue).removeAttribute('aria-invalid');
			$(DOMstrings.error).hidden = true;
		},

		displayBudget: function(obj){
			// a zero budget is shown as "+ 0.00", only a deficit gets "-"
			var type = obj.budget >= 0 ? 'inc' : 'exp';
			var meter = $(DOMstrings.meter);
			var pct = obj.percentage;

			$(DOMstrings.budgetLabel).textContent = formatNumber(obj.budget,type);
			$(DOMstrings.incomeLabel).textContent = formatNumber(obj.totalInc,'inc');
			$(DOMstrings.expensesLabel).textContent = formatNumber(obj.totalExp,'exp');
			$(DOMstrings.percentageLabel).textContent = pct >= 0 ? pct + '%' : '\u2014';

			$(DOMstrings.summary).classList.toggle('is-deficit', obj.budget < 0);
			$(DOMstrings.meterFill).style.width = (pct >= 0 ? Math.min(pct,100) : 0) + '%';
			meter.classList.toggle('is-over', pct > 100);
			meter.setAttribute('aria-valuenow', pct >= 0 ? Math.min(pct,100) : 0);
			meter.setAttribute('aria-valuetext', pct >= 0 ? pct + '% of income spent' : 'No income yet');

			// spent / left split under the meter (Navan budget card)
			var left = $(DOMstrings.meterLeft);
			left.hidden = pct < 0;
			left.textContent = pct > 100 ? (pct - 100) + '% over' : (100 - pct) + '% left';

			// daily allowance (Quicken "left per day", Rocket Money "$/day for the next N days")
			var daily = $(DOMstrings.daily);
			var days = period.daysLeft;
			if(obj.totalInc === 0 && obj.totalExp === 0){
				daily.textContent = 'Add your income to see how much you can spend each day.';
			}else if(obj.budget > 0){
				daily.textContent = 'About ' + formatPlain(obj.budget / days) + ' a day for the ' +
					(days === 1 ? 'last day' : days + ' days left') + ' in ' + period.month + '.';
			}else if(obj.budget === 0){
				daily.textContent = 'Every bit of income is spent: nothing left for the rest of ' + period.month + '.';
			}else{
				daily.textContent = 'You are ' + formatPlain(obj.budget) + ' over budget this month.';
			}

			if(typeof obj.countInc === 'number'){
				setCount(DOMstrings.incomeCount,obj.countInc);
				setCount(DOMstrings.expensesCount,obj.countExp);
			}
		},

		displayPercentages: function(percentages){
			nodeListForEach(document.querySelectorAll(DOMstrings.expensesPercLabel),function(current,index){
				current.textContent = percentages[index] >= 0 ? percentages[index] + '%' : '\u2014';
				// width of the share-of-income bar under the expense name
				current.closest('.item').style.setProperty('--share', (percentages[index] >= 0 ? Math.min(percentages[index],100) : 0) + '%');
			});
		},

		displayMonth: function(){
			var now = new Date();
			var daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
			period.month = months[now.getMonth()];
			period.daysLeft = daysInMonth - now.getDate() + 1;
			// The demo keeps the year the app was made (2017); the month and the days left are today's.
			$(DOMstrings.dateLabel).textContent = period.month + ' ' + SITE_YEAR;
		},

		changedType: function(){
			var type = $(DOMstrings.inputType + ' input:checked').value;
			$(DOMstrings.composer).setAttribute('data-mode',type);
			$(DOMstrings.inputBtnLabel).textContent = type === 'exp' ? 'Add expense' : 'Add income';
			$(DOMstrings.amountSign).textContent = type === 'exp' ? '\u2212' : '+';
		},

		// live "available after this entry" line under the form (Monarch "new balance")
		displayPreview: function(budget){
			var input = this.getInput();
			var preview = $(DOMstrings.preview);
			var value = Math.round(input.value * 100) / 100;
			if(input.rawValue === '' || !isFinite(value) || value <= 0){
				preview.hidden = true;
				return;
			}
			var after = Math.round((budget + (input.type === 'exp' ? -value : value)) * 100) / 100;
			$(DOMstrings.previewValue).textContent = formatNumber(after, after >= 0 ? 'inc' : 'exp');
			preview.classList.toggle('is-negative', after < 0);
			preview.hidden = false;
		},

		getDOMstrings: function(){
			return DOMstrings;
		}
	};
})();

// GLOBAL APP CONTROLLER
var controller = (function(budgetCtrl,UICtrl){

	var DOM = UICtrl.getDOMstrings();

	var setupEventListeners = function(){
		// a real <form>: Enter in a field submits, but Enter on other buttons
		// (delete, sample data) no longer adds an item as a side effect
		document.querySelector(DOM.form).addEventListener('submit',function(e){
			e.preventDefault();
			ctrlAddItem();
		});
		document.querySelector(DOM.container).addEventListener('click',ctrlDeleteItem);
		document.querySelector(DOM.sampleBtn).addEventListener('click',ctrlLoadSample);
		document.querySelector(DOM.inputType).addEventListener('change',function(){
			UICtrl.changedType();
			updatePreview();
		});
		document.querySelector(DOM.inputDescription).addEventListener('input',UICtrl.clearError);
		document.querySelector(DOM.inputValue).addEventListener('input',function(){
			UICtrl.clearError();
			updatePreview();
		});
	};

	var updatePreview = function(){
		UICtrl.displayPreview(budgetCtrl.getBudget().budget);
	};

	var refresh = function(){
		budgetCtrl.calculateBudget();
		UICtrl.displayBudget(budgetCtrl.getBudget());
		budgetCtrl.calculatePercentages();
		UICtrl.displayPercentages(budgetCtrl.getPercentages());
		updatePreview();
	};

	var ctrlAddItem = function(){
		var input = UICtrl.getInput();

		if(input.description === ''){
			UICtrl.showError('Add a short description, for example "Salary" or "Groceries".','description');
			return;
		}
		// isFinite also rejects NaN and huge inputs such as 1e400 (Infinity)
		if(input.rawValue === '' || !isFinite(input.value)){
			UICtrl.showError('Enter an amount, for example 120 or 49.99.','value');
			return;
		}
		// store cents-exact values; anything that rounds to 0.00 is rejected
		input.value = Math.round(input.value * 100) / 100;
		if(input.value <= 0){
			UICtrl.showError('The amount must be more than 0.00.','value');
			return;
		}

		UICtrl.clearError();
		UICtrl.addListItem(budgetCtrl.addItem(input.type,input.description,input.value),input.type);
		UICtrl.clearFields();
		refresh();
	};

	// demo helper: fill the lists with a few example entries
	var sampleData = [
		['inc','Salary',4200],
		['inc','Freelance project',850.5],
		['inc','Sold old bike',120],
		['exp','Apartment rent',1350],
		['exp','Groceries',435.28],
		['exp','Utilities',142.9],
		['exp','Gym membership',39.99]
	];

	var ctrlLoadSample = function(){
		sampleData.forEach(function(row){
			UICtrl.addListItem(budgetCtrl.addItem(row[0],row[1],row[2]),row[0]);
		});
		refresh();
		this.hidden = true;
		document.querySelector(DOM.inputDescription).focus();
	};

	var ctrlDeleteItem = function(e){
		var btn = e.target.closest ? e.target.closest('.item__delete--btn') : null;
		var item, itemID, splitID, next;

		if(!btn || !this.contains(btn)){
			return;
		}
		item = btn.closest('.item');
		itemID = item ? item.id : '';

		if(/^(inc|exp)-\d+$/.test(itemID)){
			splitID = itemID.split('-');
			// keep keyboard focus in the list: next row, else previous row, else the form
			next = item.nextElementSibling || item.previousElementSibling;

			budgetCtrl.deleteItem(splitID[0],parseInt(splitID[1],10));
			UICtrl.deleteListItem(itemID);
			refresh();

			(next ? next.querySelector('.item__delete--btn') : document.querySelector(DOM.inputDescription)).focus();
		}
	};

	return {
		init: function(){
			UICtrl.displayMonth();
			UICtrl.changedType();
			refresh();
			setupEventListeners();
		}
	};

})(budgetController,UIController);

controller.init();
