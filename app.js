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
			data.budget = data.totals.inc - data.totals.exp;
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
	var DOMstrings = {
		form: '.add__container',
		inputType: '.add__type',
		inputDescription: '.add__description',
		inputValue: '.add__value',
		inputBtn: '.add__btn',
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
					'<span class="item__description">' + desc + '</span>' +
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

			if(typeof obj.countInc === 'number'){
				setCount(DOMstrings.incomeCount,obj.countInc);
				setCount(DOMstrings.expensesCount,obj.countExp);
			}
		},

		displayPercentages: function(percentages){
			nodeListForEach(document.querySelectorAll(DOMstrings.expensesPercLabel),function(current,index){
				current.textContent = percentages[index] >= 0 ? percentages[index] + '%' : '\u2014';
				// share-of-income bar behind the row (Monarch-style cash-flow rows)
				current.closest('.item').style.setProperty('--share', (percentages[index] >= 0 ? Math.min(percentages[index],100) : 0) + '%');
			});
		},

		displayMonth: function(){
			var now = new Date();
			var months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
			$(DOMstrings.dateLabel).textContent = months[now.getMonth()] + ' ' + now.getFullYear();
		},

		changedType: function(){
			var type = $(DOMstrings.inputType + ' input:checked').value;
			$(DOMstrings.composer).setAttribute('data-mode',type);
			$(DOMstrings.inputBtnLabel).textContent = type === 'exp' ? 'Add expense' : 'Add income';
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
		document.querySelector(DOM.inputType).addEventListener('change',UICtrl.changedType);
		document.querySelector(DOM.inputDescription).addEventListener('input',UICtrl.clearError);
		document.querySelector(DOM.inputValue).addEventListener('input',UICtrl.clearError);
	};

	var refresh = function(){
		budgetCtrl.calculateBudget();
		UICtrl.displayBudget(budgetCtrl.getBudget());
		budgetCtrl.calculatePercentages();
		UICtrl.displayPercentages(budgetCtrl.getPercentages());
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
