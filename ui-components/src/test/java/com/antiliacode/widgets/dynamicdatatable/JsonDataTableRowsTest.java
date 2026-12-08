/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.dynamicdatatable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.model.Model;
import org.apache.wicket.util.string.Strings;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.dynamicdatatable.BeanDataTableContractTest.Person;
import com.antiliacode.widgets.dynamicdatatable.JsonDataTableContractTest.Counted;
import com.antiliacode.widgets.dynamicdatatable.JsonDataTableContractTest.PeopleTable;
import com.antiliacode.widgets.dynamicdatatable.JsonDataTableContractTest.TablePage;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

class JsonDataTableRowsTest extends WicketTestCase
{
	private static final Pattern ROWS_URL = Pattern.compile("data-dt-rows=\"([^\"]*)\"");

	private String rowsUrl()
	{
		Matcher url = ROWS_URL.matcher(tester.getLastResponseAsString());
		assertTrue(url.find(), tester.getLastResponseAsString());
		return Strings.unescapeMarkup(url.group(1)).toString().replaceFirst("^\\./", "");
	}

	private JSONObject rows(String url)
	{
		tester.executeUrl(url);
		assertEquals("application/json", tester.getLastResponse().getContentType().split(";")[0]);
		return new JSONObject(tester.getLastResponseAsString());
	}

	private static List<String> keys(JSONObject answer)
	{
		JSONArray rows = answer.getJSONArray("rows");
		return java.util.stream.IntStream.range(0, rows.length())
			.mapToObj(index -> rows.getJSONObject(index).getString("key")).toList();
	}

	@Test
	void writesItsRowsAndAnswersThemAsJsonOfTheRowsSchema()
	{
		TablePage page = new TablePage(new Counted(900).disable(1L, "Busy now"));
		tester.startPage(page);
		assertTrue(page.table.isRenderedOnServer());
		String written = tester.getLastResponseAsString();
		assertFalse(written.contains("Wicket.DynamicDataTable"), written);
		assertTrue(written.contains("<tr data-key=\"3\" data-number=\"3\" class=\"even\">"), written);

		JSONObject answer = rows(rowsUrl() + "&first=0&count=2");
		assertEquals(List.of("1", "2"), keys(answer));
		assertEquals(900, answer.getInt("itemCount"));
		assertEquals(0, answer.getInt("currentPage"));
		assertEquals(900, answer.getJSONObject("footer").getInt("count"));
		JSONObject first = answer.getJSONArray("rows").getJSONObject(0);
		assertEquals(1, first.getInt("number"));
		assertFalse(first.getBoolean("selected"));
		assertEquals("Person 037", first.getJSONObject("data").getString("name"));
		assertEquals("Busy now", first.getJSONObject("disabledActions").getString("greet"));
	}

	@Test
	void givesNoRowsToAnotherPageNorToAStaleRenderOfItsOwn()
	{
		TablePage page = new TablePage(new Counted(900));
		tester.startPage(page);
		String stale = rowsUrl();
		tester.startPage(page);
		String fresh = rowsUrl();
		assertFalse(stale.equals(fresh), stale);
		assertEquals(List.of("1", "2", "3"), keys(rows(fresh)));
		assertNoRows(stale);

		tester.startPage(new FixturePage("<div></div>"));
		assertNoRows(fresh.replaceFirst("\\?\\d+-\\d+", "?" + tester.getLastRenderedPage().getPageId() + "-0"));
	}

	private void assertNoRows(String url)
	{
		try
		{
			tester.executeUrl(url);
		}
		catch (RuntimeException refused)
		{
			return;
		}
		assertFalse(String.valueOf(tester.getLastResponse().getContentType()).startsWith("application/json"));
		assertFalse(tester.getLastResponseAsString().contains("\"rows\""));
	}

	@Test
	void answersTheRowsAnInfiniteTableAsksAfterThoseItShows()
	{
		TablePage page = new TablePage(new Counted(8));
		page.table.setInfiniteScroll(true);
		tester.startPage(page);
		assertTrue(tester.getLastResponseAsString().contains("class=\"ant-data-table-more\""));

		String url = rowsUrl();
		assertEquals(List.of("4", "5", "6"), keys(rows(url + "&first=3&count=3")));
		assertEquals(6, page.table.getShownRowCount());
		assertEquals(List.of("1", "2", "3", "4", "5", "6"), keys(rows(url + "&first=0&count=6")));

		TableClicks.send(tester, page.table, BaseDynamicDataTable.MORE_ACTION, null, null);
		assertEquals(8, page.table.getShownRowCount());
		tester.assertComponentOnAjaxResponse(page.table.getRowsBody());
		assertFalse(tester.getLastResponseAsString().contains("ant-data-table-more"));
	}

	@Test
	void recountsRewritingItsRowsOnlyWhenTheirCountOrPageChanged()
	{
		TablePage page = new TablePage(new Counted(900));
		tester.startPage(page);

		TableClicks.send(tester, page.table, BaseDynamicDataTable.RECOUNT_ACTION, null, null);
		assertTrue(tester.getLastResponseAsString().contains("Showing 1 to 3 of 900"));
		assertFalse(tester.getLastResponseAsString().contains("ant-data-table-row-template"));

		page.table.setCurrentPage(2);
		TableClicks.send(tester, page.table, BaseDynamicDataTable.RECOUNT_ACTION, null, null);
		assertTrue(tester.getLastResponseAsString().contains("data-dt-first=\"6\""));
	}

	@Test
	void buildsItsPushesAsCallsOfTheModule()
	{
		TablePage page = new TablePage(new Counted(900).hide(2L));
		tester.startPage(page);
		PeopleTable table = page.table;
		IJsonSerializer json = table.getJsonSerializer();

		JSONObject refresh = new JSONObject(json.toJson(table.newRefreshMessage()));
		assertEquals("antilia-table-rows", refresh.getString("call"));
		assertEquals(new JSONObject().put("id", table.getMarkupId()).toString(),
			refresh.getJSONObject("args").toString());

		JSONObject update = new JSONObject(json.toJson(table.newUpdateRowsMessage(
			List.of(new Person(5)))));
		JSONObject answer = update.getJSONObject("args").getJSONObject("answer");
		assertEquals(table.getMarkupId(), update.getJSONObject("args").getString("id"));
		assertEquals(List.of("5"), keys(answer));
		assertEquals(900, answer.getInt("itemCount"));

		JSONObject row = new JSONObject(json.toJson(table.newUpdateRowMessage(
			new Person(2)))).getJSONObject("args").getJSONObject("row");
		assertEquals("2", row.getString("key"));
		assertEquals("Person 074", row.getJSONObject("data").getString("name"));
		assertEquals("greet", row.getJSONArray("hiddenActions").getString(0));
		assertFalse(row.has("number"));
	}

	@Test
	void staysOnTheOldScriptWithAnEngineARawTemplateOrAMessageTypeOfItsOwn()
	{
		TablePage engine = new TablePage(new Counted(3));
		engine.table.setTemplateEngine(new HandlebarsTemplateEngine());
		List<IDynamicColumn<Person>> columns = new ArrayList<>(PeopleTable.columns());
		columns.set(1, new DynamicColumn<>(Model.of("Name"), "<b title=\"{{name}}\">{{{name}}}</b>"));
		TablePage raw = new TablePage(new PeopleTable(new Counted(3), columns));
		TablePage typed = new TablePage(new Counted(3));
		typed.table.addMessageType(new IWebSocketMessageType()
		{
			private static final long serialVersionUID = 1L;

			@Override
			public String getTypeId()
			{
				return "own";
			}

			@Override
			public String getTypeFunction()
			{
				return "function (message) {}";
			}
		});
		for (TablePage page : List.of(engine, raw, typed))
		{
			tester.startPage(page);
			assertFalse(page.table.isRenderedOnServer());
			assertTrue(tester.getLastResponseAsString().contains("new Wicket.DynamicDataTable("));
			assertFalse(tester.getLastResponseAsString().contains("ant-data-table-row-template"));
		}
	}
}
