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
package com.antiliacode.widgets.demo.islands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.Keys;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.logging.LogEntry;
import org.openqa.selenium.support.ui.WebDriverWait;

import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.demo.SeleniumBrowser;
import com.antiliacode.widgets.demo.datatable.DatabaseLocator;

/**
 * Drives {@link JsonTableIslandPage} in Chrome and in Firefox: the rows paged, sorted and filtered
 * in each table, a user changed in an island or in the form of Wicket shown by both, what Wicket
 * rejects shown in the form of the island, the selection shown by Wicket and forgotten once the user
 * is deleted, and the tables living through a re-render of their container. Runs with
 * {@code -Pselenium}, see {@link SeleniumBrowser}.
 */
@EnabledIfSystemProperty(named = "wicket.selenium", matches = "true")
class JsonTableIslandBrowserTest extends JettyTestCase
{
	private WebDriver driver;

	private WebDriverWait wait;

	private SeleniumBrowser browser;

	/**
	 * A thousand users again: on this line every visitor shares them, and the tests before this
	 * one changed and deleted some.
	 */
	@BeforeEach
	void startWithAThousandUsers()
	{
		DatabaseLocator.reset();
	}

	@Override
	@AfterEach
	public void after() throws Exception
	{
		if (driver != null)
		{
			driver.quit();
		}
		super.after();
	}

	static Stream<Arguments> tables()
	{
		return Stream.of(SeleniumBrowser.values()).flatMap(browser -> Stream.of("react", "svelte")
			.map(framework -> Arguments.of(browser, framework)));
	}

	private static String other(String framework)
	{
		return "react".equals(framework) ? "svelte" : "react";
	}

	@ParameterizedTest
	@MethodSource("tables")
	void pagesSortsAndFiltersATableLeavingTheOtherAlone(SeleniumBrowser browser, String framework)
	{
		open(browser);
		String untouched = cell(other(framework), 0, LAST_NAME);

		table(framework).findElement(By.cssSelector("thead a.next")).click();
		wait.until(d -> label(framework).equals("Showing 26 to 50 of 1000"));
		assertEquals("26", cell(framework, 0, 1));

		sortByLastName(framework);
		wait.until(d -> label(framework).equals("Showing 1 to 25 of 1000") &&
			cell(framework, 0, LAST_NAME).startsWith("A"));

		filter(framework).sendKeys("Rossi");
		wait.until(d -> !rows(framework).isEmpty() && rows(framework).size() < 100 &&
			label(framework).matches("Showing 1 to \\d+ of \\d\\d") &&
			cell(framework, 0, LAST_NAME).equals("Rossi"));

		assertEquals("Showing 1 to 25 of 1000", label(other(framework)));
		assertEquals(untouched, cell(other(framework), 0, LAST_NAME));
		assertNoErrors();
	}

	@ParameterizedTest
	@MethodSource("tables")
	void showsAUserChangedInAnIslandInBothTables(SeleniumBrowser browser, String framework)
	{
		open(browser);
		action(framework, 0, "edit");
		// still the first one: the users are sorted by their first names
		type(form(framework).findElement(By.name("firstName")), "Aaron");
		save(framework);

		wait.until(d -> cell("react", 0, FIRST_NAME).equals("Aaron") &&
			cell("svelte", 0, FIRST_NAME).equals("Aaron"));
		assertTrue(table(framework).findElement(By.cssSelector(".feedbackPanel")).getText()
			.startsWith("Saved Aaron"));
		assertTrue(events().contains("both tables told"), events());
		assertNoErrors();
	}

	@ParameterizedTest
	@MethodSource("tables")
	void showsInTheFormOfTheIslandWhatWicketRejects(SeleniumBrowser browser, String framework)
	{
		open(browser);
		table(framework).findElement(By.cssSelector(".ant-data-table-icon-action")).click();
		type(form(framework).findElement(By.name("firstName")), "Ada");
		save(framework);

		wait.until(d -> form(framework).findElements(By.cssSelector(".feedbackPanel li")).size() == 4);
		assertEquals("'Last name' is required.", form(framework).findElement(By.cssSelector(
			".feedbackPanel li")).getText());
		assertEquals("Ada", form(framework).findElement(By.name("firstName")).getDomProperty("value"));
		assertTrue(events().contains("rejected: 4 fields wrong"), events());
		assertEquals("1000", label("react").replaceAll(".* ", ""));
		assertNoErrors();
	}

	@ParameterizedTest
	@MethodSource("tables")
	void editsAUserInTheFormOfWicket(SeleniumBrowser browser, String framework)
	{
		open(browser);
		action(framework, 1, "edit");
		form(framework);
		table(framework).findElement(By.cssSelector(".table-island__edit-in-wicket button")).click();

		WebElement firstName = wait.until(d -> d.findElement(By.cssSelector(
			"form.user-edit input[maxlength='60'][name='firstName']")));
		assertEquals(0, table(framework).findElements(By.cssSelector(".modal-dialog")).size());
		type(firstName, "Aaron");
		driver.findElement(By.cssSelector("form.user-edit button[name='save']")).click();

		wait.until(d -> cell("react", 0, FIRST_NAME).equals("Aaron") &&
			cell("svelte", 0, FIRST_NAME).equals("Aaron"));
		assertTrue(events().contains("saved, both tables told"), events());
		assertNoErrors();
	}

	@ParameterizedTest
	@MethodSource("tables")
	void showsTheSelectionInWicketAndForgetsAUserDeleted(SeleniumBrowser browser, String framework)
	{
		open(browser);
		String first = name(framework, 0);
		String second = name(framework, 1);
		for (String each : List.of("react", "svelte"))
		{
			select(each, 0);
			select(each, 1);
			wait.until(d -> count(each).equals("2 selected"));
		}
		wait.until(d -> selected("react").equals("2 selected: " + first + ", " + second) &&
			selected("svelte").equals(selected("react")));

		action(framework, 0, "delete");
		wait.until(d -> table(framework).findElement(By.cssSelector(
			".modal-dialog .ant-button--danger"))).click();

		for (String each : List.of("react", "svelte"))
		{
			wait.until(d -> label(each).equals("Showing 1 to 25 of 999"));
			wait.until(d -> count(each).equals("1 selected"));
			wait.until(d -> name(each, 0).equals(second));
		}
		wait.until(d -> selected("react").equals("1 selected: " + second) &&
			selected("svelte").equals("1 selected: " + second));
		assertNoErrors();
	}

	@ParameterizedTest
	@MethodSource("tables")
	void goesToTheLastPageOnceTheOneShownHasNoUsersAnyMore(SeleniumBrowser browser,
		String framework)
	{
		open(browser);
		String last = other(framework);
		// the whole last page deleted, user by user
		table(last).findElement(By.cssSelector("thead a.last")).click();
		wait.until(d -> label(last).equals("Showing 976 to 1000 of 1000"));
		for (int user = 0; user < 25; user++)
		{
			int left = 999 - user;
			action(last, 0, "delete");
			wait.until(d -> table(last).findElement(By.cssSelector(
				".modal-dialog .ant-button--danger"))).click();
			wait.until(d -> label(framework).equals("Showing 1 to 25 of " + left));
			wait.until(d -> label(last).endsWith(" of " + left) && label(last).startsWith(
				left > 975 ? "Showing 976 to " + left : "Showing 951 to 975"));
		}
		wait.until(d -> rows(last).size() == 25);
		assertNoErrors();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void keepsTheTablesLivingWhenWicketRendersTheirContainerAgain(SeleniumBrowser browser)
	{
		open(browser);
		List<String> frameworks = List.of("react", "svelte");
		for (String framework : frameworks)
		{
			sortByLastName(framework);
			wait.until(d -> cell(framework, 0, LAST_NAME).startsWith("A"));
			table(framework).findElement(By.cssSelector("thead a.next")).click();
			wait.until(d -> label(framework).equals("Showing 26 to 50 of 1000"));
			select(framework, 1);
			wait.until(d -> count(framework).equals("1 selected"));
			WebElement chooser = table(framework).findElement(By.cssSelector(
				"thead .ant-data-table-column-chooser"));
			chooser.findElement(By.tagName("summary")).click();
			chooser.findElement(By.cssSelector("[data-dt-column='city']")).click();
			chooser.findElement(By.cssSelector("[data-dt-apply]")).click();
			wait.until(d -> headers(framework).contains("City") && rows(framework).size() == 25);
			assertEquals("1 selected", count(framework), "the columns keep the selection");
			((JavascriptExecutor)driver).executeScript("arguments[0].scrollTop = 120;",
				body(framework));
			wait.until(d -> scrolled(framework) == 120);
		}
		String mounted = mountedAt("react");
		WebElement row = rows("react").get(1);

		driver.findElement(By.linkText("Re-render the container")).click();

		for (String framework : frameworks)
		{
			wait.until(d -> life(framework).endsWith("props updated: 1"));
			assertEquals("Showing 26 to 50 of 1000", label(framework));
			assertTrue(headers(framework).contains("City"));
			assertEquals("1 selected", count(framework));
			assertTrue(rows(framework).get(1).findElement(By.cssSelector(".ant-data-table-select"))
				.isSelected());
			wait.until(d -> scrolled(framework) == 120);
			assertTrue(selected(framework).startsWith("1 selected"), selected(framework));
		}
		assertEquals(mounted, mountedAt("react"));
		assertEquals(row, rows("react").get(1), "the same element, moved into the new host");

		// the tables still act
		table("react").findElement(By.cssSelector("thead a.prev")).click();
		wait.until(d -> label("react").equals("Showing 1 to 25 of 1000"));

		driver.findElement(By.linkText("Replace the islands")).click();

		for (String framework : frameworks)
		{
			wait.until(d -> life(framework).endsWith("props updated: 0"));
			wait.until(d -> label(framework).equals("Showing 1 to 25 of 1000") &&
				!headers(framework).contains("City"));
			assertEquals("", count(framework));
			assertEquals("Nobody selected", selected(framework));
		}
		assertNoErrors();
	}

	@ParameterizedTest
	@MethodSource("tables")
	void scrollsTheTableSidewaysInABoxOfItsOwnOnAPhone(SeleniumBrowser browser, String framework)
	{
		open(browser, 500, 1600);
		JavascriptExecutor script = (JavascriptExecutor)driver;
		assertEquals(Boolean.TRUE, script.executeScript(
			"return document.documentElement.scrollWidth <= window.innerWidth;"), "the page");
		WebElement box = table(framework).findElement(By.className("table-island__table"));
		assertEquals(Boolean.TRUE, script.executeScript(
			"return arguments[0].scrollWidth > arguments[0].clientWidth;", box), "the table");
		List<WebElement> headers = table(framework).findElements(By.cssSelector(
			"tr.ant-data-table-headers th"));
		assertTrue(headers.get(0).getSize().getWidth() >= 36, "the checkboxes");
		assertTrue(headers.get(LAST_NAME).getSize().getWidth() >= 130, "the names");

		action(framework, 0, "edit");
		WebElement body = form(framework).findElement(By.xpath(
			"./ancestor::*[contains(@class, 'modal-dialog-body')]"));
		assertEquals(Boolean.TRUE, script.executeScript(
			"return arguments[0].scrollWidth <= arguments[0].clientWidth;", body), "the form");
		assertNoErrors();
	}

	private static final int FIRST_NAME = 4;

	private static final int LAST_NAME = 5;

	private void open(SeleniumBrowser browser)
	{
		open(browser, 1300, 1600);
	}

	private void open(SeleniumBrowser browser, int width, int height)
	{
		this.browser = browser;
		driver = browser.newDriver(width, height);
		wait = new WebDriverWait(driver, Duration.ofSeconds(10), Duration.ofMillis(20));
		wait.ignoring(StaleElementReferenceException.class, IndexOutOfBoundsException.class);
		driver.get("http://localhost:" + localPort + "/" + JsonTableIslandPage.PATH);
		wait.until(d -> d.findElements(By.className("table-island")).size() == 2 &&
			rows("react").size() == 25 && rows("svelte").size() == 25);
		wait.until(d -> d.findElements(By.className("table-island__summary")).size() == 2);
	}

	private WebElement table(String framework)
	{
		return driver.findElement(By.className("table-island--" + framework));
	}

	private List<WebElement> rows(String framework)
	{
		return table(framework).findElements(By.cssSelector(
			"table.ant-data-table tbody tr[data-key]"));
	}

	private String cell(String framework, int row, int column)
	{
		return rows(framework).get(row).findElements(By.tagName("td")).get(column).getText();
	}

	private String name(String framework, int row)
	{
		return cell(framework, row, FIRST_NAME) + " " + cell(framework, row, LAST_NAME);
	}

	private List<String> headers(String framework)
	{
		return table(framework).findElements(By.cssSelector("tr.ant-data-table-headers th")).stream()
			.map(header -> header.getText().replaceAll("[▲▼]", "").trim())
			.toList();
	}

	private void sortByLastName(String framework)
	{
		table(framework).findElements(By.cssSelector("tr.ant-data-table-headers th")).stream()
			.filter(header -> header.getText().contains("Last Name"))
			.findFirst()
			.orElseThrow()
			.findElement(By.cssSelector("a.ant-data-table-sort"))
			.click();
	}

	private WebElement filter(String framework)
	{
		return table(framework).findElement(By.cssSelector(".user-filter input"));
	}

	private String label(String framework)
	{
		return table(framework).findElement(By.cssSelector("thead .navigatorLabel")).getText();
	}

	private String count(String framework)
	{
		List<WebElement> count = table(framework).findElements(By.cssSelector(
			"thead .ant-data-table-selection-count"));
		return count.isEmpty() ? "" : count.get(0).getText();
	}

	/**
	 * @return what the panel of Wicket tells of the selection in an island
	 */
	private String selected(String framework)
	{
		return driver.findElements(By.cssSelector(".table-islands__selection dd"))
			.get("react".equals(framework) ? 0 : 1).getText();
	}

	private String events()
	{
		return driver.findElement(By.className("islands__events")).getText();
	}

	private void select(String framework, int row)
	{
		rows(framework).get(row).findElement(By.cssSelector(".ant-data-table-select")).click();
	}

	private void action(String framework, int row, String action)
	{
		wait.until(d -> {
			rows(framework).get(row).findElement(By.cssSelector("[data-dt-action='" + action + "']"))
				.click();
			return true;
		});
	}

	private WebElement form(String framework)
	{
		return wait.until(d -> table(framework).findElement(By.cssSelector(
			".modal-dialog form.user-edit")));
	}

	private void save(String framework)
	{
		form(framework).findElement(By.cssSelector("button[type='submit']")).click();
	}

	private static void type(WebElement input, String text)
	{
		input.sendKeys(Keys.END);
		input.sendKeys(Keys.BACK_SPACE.toString().repeat(input.getDomProperty("value").length()) +
			text);
	}

	private WebElement body(String framework)
	{
		return table(framework).findElement(By.className("ant-data-table-body"));
	}

	private int scrolled(String framework)
	{
		return (int)Math.round(Double.parseDouble(body(framework).getDomProperty("scrollTop")));
	}

	private String life(String framework)
	{
		return table(framework).findElement(By.className("table-island__life")).getText();
	}

	private String mountedAt(String framework)
	{
		return life(framework).split(" · ")[0];
	}

	/**
	 * Fails on errors in Chrome's console, a script the policy blocked for one.
	 */
	private void assertNoErrors()
	{
		if (browser != SeleniumBrowser.CHROME)
		{
			return;
		}
		List<LogEntry> errors = driver.manage().logs().get("browser").getAll().stream()
			.filter(entry -> entry.getLevel().intValue() >= java.util.logging.Level.SEVERE
				.intValue())
			.filter(entry -> !entry.getMessage().contains("/favicon.ico"))
			.toList();
		assertEquals(List.of(), errors, "errors in the console");
	}
}
